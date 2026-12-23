# Social posts (Laurie's brief, 22 Dec 2026)

One post and one thumbnail in AMA OS, sent to each of AMA's channels through GHL. Screen: `site/social.js` (thumbnail templates and video
work: `site/socialmedia.js`). Rules and sending: `supabase/functions/_shared/social.ts`. Tables: migration `0178_social.sql`.

## How it works
- **AMA OS holds the schedule** and gives GHL a post only when it is due (timer `social`, every minute), one GHL post per channel. So a
  story can't go out unapproved, and a post can be changed or cancelled until it goes.
- **Two levels** in Staff access: `soc.stories` (stories only, each approved by Laurie or Mark) and `soc.pub` (everything). Admins count as Publishers.
- **Never twice:** if GHL gives no clear answer the channel shows "Check the channel" and AMA OS doesn't try again by itself.
- **Videos are prepared on the staff member's device** (Mediabunny, `site/vendor/`): the Facebook and TikTok version has the thumbnail at
  the start and the sound moved by the same amount. Instagram and LinkedIn get the original plus the 9:16 cover. Files that aren't MP4, or are
  over 95 MB, are made into a smaller MP4. Files go to the private bucket `amaos-social`; GHL gets links that end after 7 days.
- Caption suggestions use the existing Claude key and its limits (`costguard.ts`). Only typed words are sent, never the picture or video.

## Turning it on
1. In GHL, the private integration behind `GHL_TOKEN` needs the Social Planner scopes (accounts, posts: read and write) and View Users.
   Or put a GHL user id in `ama_os.settings` as `social_ghl_user`.
2. Check Supabase Storage's project-wide upload limit is at least 100 MB (the default can be 50 MB).
3. It starts **switched off** (automation `social_posts`, owner `hub`): due posts are marked "Test only". Mark or Tate switches it on in the screen.
4. Post one real test to each channel and check the thumbnail, the sound, and what GHL sends back (`social_targets.detail`), including the live link.
5. After Mark's OK: `SOC_ALL = true` in **both** `_shared/social.ts` and `site/index.html`, then give people a level in Staff access.
   Laurie needs Publisher to approve stories, and alerts turned on on her phone.

## Not built
- YouTube (stage 3, connects directly). YouTube is greyed out until then.
- Instagram collaborators, and tagging pages on Facebook and LinkedIn: GHL's public API has no fields for them (checked 23 Dec 2026).
- Connecting or removing channels stays in GHL.

## Tests
`tests/social/run.sh` (rules, throwaway Postgres) and `node tests/social/screen.test.mjs` (the screen, real browser and video).
