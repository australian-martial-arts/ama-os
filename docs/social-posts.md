# Social posts (Laurie's brief, 22 Dec 2026)

One post and one thumbnail in AMA OS, sent to each of AMA's channels: YouTube directly, the rest through GHL. Screen: `site/social.js` (thumbnail templates and video
work: `site/socialmedia.js`; story and photo editor: `site/socialedit.js`). Rules and sending: `supabase/functions/_shared/social.ts`; YouTube: `_shared/youtube.ts`. Tables:
migrations `0179_social.sql` and `0180_social_youtube.sql`.

## How it works
- **AMA OS holds the schedule** and gives GHL a post only when it is due (timer `social`, every minute), one GHL post per channel. So a
  story can't go out unapproved, and a post can be changed or cancelled until it goes.
- **Calendar**: a week (default) or a month, remembered on each device. Add on a day starts a post for 4pm that day. Posts that need a look or an OK are listed above it.
- **Remove from calendar** archives a finished post (`hidden_at`). The row stays, and so does the post on the channel.
- **Two levels** in Staff access (the Marketing group): `soc.stories` (stories only, each approved by Laurie or Mark) and `soc.pub` (everything). Admins count as Publishers.
- **Never twice:** if GHL gives no clear answer the channel shows "Check the channel" and AMA OS doesn't try again by itself.
- GHL is given each post as `published`, which sends it within about a minute (first real story: 23 Dec 2026). `previewLink` is the live link. A 273 pixel wide photo
  got "Created Post" and then vanished without an error, so photos under 320 wide are refused for Instagram.
- GHL answers "Created Post" without the post's id (seen 23 Dec 2026, its docs say otherwise), so `findPost` finds it in GHL's list by our file name.
- **Videos are prepared on the staff member's device** (Mediabunny, `site/vendor/`): the Facebook and TikTok version has the thumbnail at
  the start and the sound moved by the same amount. Instagram and LinkedIn get the original plus the 9:16 cover. Files that aren't MP4, or are
  over 95 MB, are made into a smaller MP4. Files go to the private bucket `amaos-social`; GHL gets links that end after 7 days.
- **The editor** (`socialedit.js`, 23 Dec 2026) puts words, emojis, the AMA logo and drawing on a story, photo or video by hand. They are baked into the file on the
  person's device: GHL can't add anything itself. What was added is kept in `thumb.edit` and the untouched file in `media.orig`, so a post can be opened and changed again.
  A video draft keeps the plain video (`path` = `orig`, which the server won't send) and is only made when it's really submitted.
- Caption suggestions use the existing Claude key and its limits (`costguard.ts`). Only typed words are sent, never the picture or video.

## Turning it on
1. In GHL, the private integration behind `GHL_TOKEN` needs the Social Planner scopes (accounts, posts: read and write) and View Users.
   Or put a GHL user id in `ama_os.settings` as `social_ghl_user`.
2. Check Supabase Storage's project-wide upload limit is at least 100 MB (the default can be 50 MB).
3. It starts **switched off** (automation `social_posts`, owner `hub`): due posts are marked "Test only". Mark or Tate switches it on in the screen.
4. Post one real test to each channel (with an Instagram collaborator on one) and check the thumbnail, the sound, and what GHL sends back (`social_targets.detail`), including the live link.
5. Open since 23 Dec 2026 (Mark's OK, via Tate): `SOC_ALL = true` in **both** `_shared/social.ts` and `site/index.html`. Give people a level in Staff access.
   Laurie needs Publisher to approve stories, and alerts turned on on her phone.

## YouTube
Uses its own Google app (`YT_CLIENT_ID` / `YT_CLIENT_SECRET`, saved in Settings > Connections) and sign-in (`YT_REFRESH`). The info@ inbox's app is staff-only (Internal), and Google
refuses AMA's channel there with `org_internal` (23 Dec 2026), as it's a brand account. **Don't switch the inbox's app to External**: make a separate Google Cloud project with
an External app, published (In production, not Testing: Testing sign-ins end after 7 days).
1. Phone verify AMA's channel at youtube.com/verify. Without it YouTube refuses thumbnails.
2. In that separate Google Cloud project: turn on **YouTube Data API v3**, and on the OAuth client add this authorised redirect URI:
   `https://ptdrcxngaptcgswfbjhg.supabase.co/functions/v1/amaos-sync?youtube=cb`
3. On Social posts an admin presses **Connect YouTube** and picks AMA's channel. Google warns that it hasn't checked the app: Advanced,
   then continue.

- When a Short is due it goes up **private**, waits for YouTube to process it, gets its thumbnail, then goes public. So it's public a few
  minutes after the set time (a post can still be changed or cancelled right up to that time). If the thumbnail is refused it stays private
  and "Try again" carries on from there.
- It goes up in pieces that can be picked up again, so a dropped connection never makes a second Short.
- Every Short is marked "not made for kids" (the posts are for parents). Change `selfDeclaredMadeForKids` in `youtube.ts` if AMA decides otherwise.
- Google stopped locking uploads from unaudited apps to private on 2 Nov 2026 (YouTube Data API revision history), so no audit is needed.
- **Never revoke the token at Google to disconnect:** if it's the info@ login, that signs out the email inbox too. Use Disconnect on the screen.

## Google Business
Built (photos only, through GHL), but no Google Business profile is connected in GHL yet. Connect it there and it appears in the channel list.

## Not built
- Links, music, polls and tappable tags on stories: those still have to be added in the Instagram app.
- Tagging pages on Facebook and LinkedIn. GHL's API docs mention a `mentions` field, but not its format or a page search that we could read.
- Connecting or removing the other channels stays in GHL.

## Tests
`tests/social/run.sh` (rules, throwaway Postgres) and `node tests/social/screen.test.mjs` (the screen, real browser and video).
