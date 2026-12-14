# カタルシス（Catharsis）

幹線道路沿いのトイレと駐車・停車情報を、スマートフォンの地図から探して現場で登録・更新するアプリです。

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
- 「トラック停車可」は調査済みの「大駐車場あり」「路肩余裕あり」「場所選べば可」を含みます。
- 編集では既存の値を引き継ぎます。新規登録の評価項目は選択が必要です。公衆便所を選ぶとトイレ貸出は「貸出OK」になります。
- 地図は OpenStreetMap の標準タイルを使用します。地図画面内にクレジットを表示します。
