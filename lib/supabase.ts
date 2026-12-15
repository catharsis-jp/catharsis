import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Survey, Toilet } from "./toilets";

type Database = {
  public: {
    Tables: {
      toilets: {
        Row: Toilet;
        Insert: Survey;
        Update: Partial<Survey>;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
  };
};

let client: SupabaseClient<Database> | undefined;

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(".env.local に Supabase の URL と anon キーを設定してください。");
  }

  client ??= createClient<Database>(url, key);
  return client.from("toilets");
}

export async function fetchToilets(signal: AbortSignal) {
  const toilets: Toilet[] = [];
  let lastId: string | undefined;

  while (!signal.aborted) {
    const query = database().select("*").order("id").limit(500);
    if (lastId) query.gt("id", lastId);
    const { data, error } = await query.abortSignal(signal);
    if (error) throw new Error(error.message);
    if (!data?.length) return toilets;
    toilets.push(...data);
    lastId = data[data.length - 1].id;
  }

  return toilets;
}

export async function saveToilet(survey: Survey) {
  const { data, error } = await database().upsert(survey, { onConflict: "id" }).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteToilet(id: string) {
  const { error } = await database().delete().eq("id", id).select("id").single();
  if (error) throw new Error(error.message);
}

// Latitude narrows the query even across the date line. Check the exact arc distance locally.
export async function hasNearbyPin({ lat, lng, id }: Pick<Toilet, "lat" | "lng" | "id">) {
  const radians = Math.PI / 180;
  const angularRadius = 50 / 6371008.8;
  const latitudeRange = angularRadius / radians;
  const threshold = Math.sin(angularRadius / 2) ** 2;
  let lastId: string | undefined;

  while (true) {
    const query = database().select("id,lat,lng").neq("id", id)
      .gte("lat", lat - latitudeRange).lte("lat", lat + latitudeRange)
      .order("id").limit(500);
    if (lastId) query.gt("id", lastId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    if (!data.length) return false;
    for (const pin of data) {
      const distance = Math.sin((pin.lat - lat) * radians / 2) ** 2
        + Math.cos(lat * radians) * Math.cos(pin.lat * radians)
        * Math.sin((pin.lng - lng) * radians / 2) ** 2;
      if (distance <= threshold + 1e-20) return true;
    }
    lastId = data[data.length - 1].id;
  }
}
