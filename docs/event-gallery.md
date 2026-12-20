# Updating the event QR page

Keep the wallpaper QR code pointed at [measurejoy.org/event](https://measurejoy.org/event). All copies lead to the same public page, including copies from earlier events.

1. Before an event, sign in to [Site Content](https://www.measurejoy.org/admin/content). Select **Event gallery** and clear **Gallery URL**. Choose **Review & publish**, check the list of pending changes, then publish. If already empty, no change is needed.
2. Open the QR link in a private window. **Gallery lands tomorrow** should point to [@measurejoycamera](https://www.instagram.com/measurejoycamera/).
3. When the photos are ready, paste the full HTTPS sharing link into **Gallery URL**. Only use an album intended for everyone who can scan the code. Publish and test **Get today's gallery** signed out, including the destination’s sharing permissions.

The public page picks up the change on the next load. Guests with an old tab can refresh. Share a permanent album link directly with anyone who needs access after the next event.

## Standalone copy

The single file `app/event/index.html` also works outside the storefront. Edit the one `GALLERY_URL` constant near the top of a standalone copy. Leave the deployed source blank and use Site Content on the website. A published value, including an empty string, takes precedence.

[Events](https://measurejoy.org/events) and [individual rentals](https://measurejoy.org/rentals) have separate rate calculators. They open an email draft to Christian for availability and final pricing. No reservation, charge or deposit hold is made on these pages.
