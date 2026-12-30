# Event photos from a phone

Keep the wallpaper QR code pointed at [measurejoy.org/event](https://measurejoy.org/event). Every copy opens the same page. It shows one event at a time. The gallery manager replaces the old external link field in Site Content.

1. Sign in to [Event galleries](https://www.measurejoy.org/admin/galleries) with your verified admin account. Before the next event, select the gallery marked **On QR** and tap **Clear QR page**. When no gallery is selected for the QR page, **Gallery lands tomorrow** opens [Instagram](https://www.instagram.com/measurejoycamera/).
2. Choose **New gallery**, enter an event name and tap **Create gallery**. Give each event a separate gallery. Guests will see the name after unlocking it.
3. Tap **Copy password** and save it privately now. You can only see it on this screen. Share it with guests separately from the link. Keep it off the QR wallpaper and social posts.
4. Tap **Add photos**, choose photos from your phone and keep the page open until the uploads finish. Review the previews and retry any failed uploads. Each gallery holds up to 500 photos. Keep your originals. The site saves JPEG copies up to 3,000 pixels on the longest edge.
5. Tap **Publish to /event** and confirm. Scan the QR code in a private browser window, enter the password and check a photo. New photos added to a published gallery are available immediately.
6. Tap **Copy guest link** to share that specific gallery with attendees. They can use it even after you change the QR destination. Include the expiry date shown in the manager.

**Clear QR page** only removes the shortcut. **Reset password** ends existing guest sessions and replaces the old password. Use it if a password is lost or shared too widely. Anyone with the link and password can view and save photos. Only upload photos suitable for all invited guests.

Ordinary access ends 30 days after the draft was created. For a published gallery whose entire photo set is cleared for ongoing sample sharing, choose **Keep as long-term sample** before expiry and confirm permission. Its link and password stay the same; the retention is 180 days and you may renew it before expiry. No new photos may be added; individual photos can be removed. **End sample access** expires it immediately and schedules deletion. Expired samples cannot be restored. Adding photos, publishing and changing passwords keep the original expiry. Hourly cleanup removes expired photos, thumbnails and gallery records. Copies already saved on guests’ devices, your originals and external albums stay where they are.

## Operations

- Apply `supabase/migrations/20261220011947_private_event_galleries.sql` and `supabase/migrations/20261230233000_sample_gallery_retention.sql` and create a private `event-photos` bucket with the Storage API. Allow only JPEG files up to 3,900,000 bytes. Keep browser roles out of the bucket and gallery tables.
- Set separate, random server-only `GALLERY_SESSION_SECRET` and `CRON_SECRET` values of at least 32 characters in production. The app uses the existing Clerk admin list, Supabase service role and database rate limiter. Rotating the session secret signs guests out.
- Vercel calls `/api/cron/event-galleries` hourly at minute 37 UTC. Check production logs for a successful response and investigate recurring failures. Cleanup removes both objects through the Storage API before deleting each photo record. It also retries interrupted removals and reclaims uploads left pending for over an hour. Expiry checks run independently on each gallery and image request.
- Keep the deployed QR template's `GALLERY_URL` empty. The server inserts the current hosted gallery link. [Event bookings](https://measurejoy.org/events) and [camera rentals](https://measurejoy.org/rentals) remain separate.
