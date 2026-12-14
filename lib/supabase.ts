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
