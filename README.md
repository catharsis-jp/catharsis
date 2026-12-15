# カタルシス（Catharsis）

幹線道路沿いのトイレと駐車・停車情報を、スマートフォンの地図から探して現場で登録・更新するアプリです。

## データベース更新

先に Supabase の SQL Editor で同梱の `migration.sql` を実行してください。既存の未調査フラグは保持されます。以後、未調査プリセットを投入するときは `is_surveyed = false` を明示してください。

- チェーン名は `chain_name` に保存します。未選択時とコンビニ以外は NULL です。旧データの店名はそのまま表示します。
- 「声かけ不要」は `no_ask`、「時間制限あり」は `time_limited`、「和式/最低限」は `basic` です。旧値の `conditional` と `dirty` は詳細画面に旧表記で表示され、編集時に選び直せます。「貸出不可」では清潔度を NULL にします。
- 「トイレOKのみ」は「貸出OK」と「声かけ不要」を表示します。新規保存時の50m判定は閲覧権限のある全ピンが対象です。

## 駐車環境の更新

既存の導入先では Supabase の SQL Editor で `parking.sql` を実行してから更新します。初回は `migration.sql` の後に実行します。既存行は読み込み時に旧表記を解釈し、編集保存時に該当するコードを保存します。旧「場所選べば可」（selective）は駐車場の規格が分からないため、詳細で「要確認」と表示し編集時に再選択します。

## ローカル起動

Node.js 22 以上と npm を使用します。展開した `catharsis` ディレクトリで実行してください。

```sh
npm install
cp .env.example .env.local
```

Supabase ダッシュボードから既存プロジェクトの URL と公開用の anon キーをコピーし、`.env.local` に設定します。

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
```

```sh
npm run dev
```

Mac のブラウザで http://localhost:3000 を開き、現在地の利用を許可します。設定値を変更したら開発サーバーを再起動してください。

## Supabase の権限

既存の `public.toilets` を使用します。この版にはログイン画面がなく、ブラウザから `anon` ロールでアクセスします。テーブルの権限と RLS ポリシーで、対象行の `SELECT`、`INSERT`、`UPDATE`、`DELETE` が許可されている必要があります。保存直後の表示と削除結果の確認にも `SELECT` が必要です。anon に全行の書き込み・削除を許可すると、公開 URL を知る人も同じ操作権限を持ちます。

## iPhone に追加

iPhone で試す場合は、公開環境またはテスト環境の HTTPS URL を用意します。Safari の共有メニューから「ホーム画面に追加」を選び、「Webアプリとして開く」が表示された場合はオンにします。ホーム画面のアイコンから独立した画面で起動できます。GPS には HTTPS または端末自身の localhost が必要です。

```sh
npm run typecheck
npm run build
npm run start
```

Service Worker は本番ビルドで登録されます。圏外で再起動した際はオフライン画面を表示します。地図タイルの取得、施設の読み込みと書き込みには通信が必要です。

## 地図の挙動

- GPS が取得できない場合は東京西部を表示します。登録位置は地図のタップまたはピンのドラッグで指定できます。
- 「トラックP・路肩余裕あり」は調査済みの「大型Pあり」「4tPあり」「路肩余裕あり」を含みます。
- 編集では既存の値を引き継ぎます。新規登録の貸出初期値は「貸出OK」です。公衆便所では「貸出OK」と「時間制限あり」を選べます。
- 地図は OpenStreetMap の標準タイルを使用します。地図画面内にクレジットを表示します。
