# Soundshelf — 5-Minute Demo Script

Start from a freshly seeded local environment:

```bash
npm run infra:up
npm run db:seed
npm run dev
```

Open `http://localhost:5173`.

## 1. Browse & Preview (0:00 – 1:00)

1. On **Home**, inspect the Hero banner, **Featured albums**, **Browse by genre**, **New releases**, and **Fresh tracks**.
2. Click any **Play** button under **Fresh tracks** — the bottom preview bar appears and starts the 30-second MP3 clip.
3. Click a genre pill (e.g. **Rock**) or type `Neon` into the top search bar and press **Enter** — playback continues uninterrupted across navigation.

## 2. Purchase as Demo Listener (1:00 – 2:30)

1. Add a track and an album to your cart while browsing (the slide-over **Cart Drawer** opens automatically).
2. Click **Checkout** in the drawer. As an anonymous visitor, you are redirected to `/login?next=%2Fcheckout`.
3. Log in with `demo@soundshelf.test` / `Demo@12345`. Your guest cart merges automatically and you land on `/checkout`.
4. Click **Pay now**, then click **Pay ₹... (test)** in the mock payment panel.
5. On `/order/:id/confirmation`, note the `SS-...` receipt number and click **Go to My library**.

## 3. Download & Order Receipt (2:30 – 3:15)

1. On `/library`, click **Download** on a purchased track — an MP3 file named `<Artist> - <Title>.mp3` downloads via a short-lived presigned URL, and the remaining download count decrements from `5` to `4`.
2. Open **Account menu -> Orders** (`/orders`), select the order, and verify the receipt view and **Print** button.

## 4. Admin Catalog & Sales Dashboard (3:15 – 5:00)

1. Open **Account menu -> Log out**, then log in as `admin@soundshelf.test` / `Admin@12345`.
2. Open **Account menu -> Admin panel** (`/admin`) to view 30-day revenue, paid orders, units sold, the daily revenue SVG chart, and top items (reflecting the purchase just completed).
3. Click **New album** (`/admin/albums/new`):
   - Click **Add artist**, create an artist, and save.
   - Enter album title, genre, release date, price in rupees, upload a cover image, and click **Create album**.
   - Under **Tracks**, add a track with an MP3 master file and click **Upload & add track** until the badge turns **Preview ready**.
4. Return to `/` — the newly published album appears under **New releases** and its track preview plays in the audio bar.
