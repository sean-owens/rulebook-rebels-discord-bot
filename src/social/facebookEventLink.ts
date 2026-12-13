// Builds a link to Facebook's "Create event" form, pre-filled from a game night.
// Facebook removed event creation from its API, so a host still has to tap
// Create — but this gets it down to adding the location and one tap.
//
// The parameters are undocumented: copied from the link behind Facebook's own
// "Make this post an event?" prompt, then checked against the live form
// (2026-12-12). What pre-fills:
//   default_title — the event name (default_name, name, title, event_name and
//     default_event_name are all ignored)
//   default_start_time (unix seconds) — the start date/time
//   default_end_time — ignored: the form always defaults the end to start + 3h,
//     both for a unix timestamp and for the form's internal format
//     (default_end_date=MM/DD/YYYY + seconds since midnight). The host is told
//     the end time to set; it's still sent in case Facebook starts honouring it.
//   default_description — the details box, but emoji show up as "�", so they're
//     stripped
//   default_theme_photo_id — the cover image (our flyer photo); if the photo no
//     longer exists, Facebook silently falls back to the Page's cover photo
//   post_id + dialog_entry_point=page_intercept_notif — attaches the new event
//     to our Facebook post. post_id alone only makes the form *say* "Your
//     original post will be tagged with this event"; the event still comes out
//     separate unless the entry point matches the one Facebook's own "make this
//     post an event?" prompt uses (verified by creating events both ways).
// Neither the location nor "In person" can be pre-filled. Tried for the
// location: default_location, default_place_name, location, place, place_name,
// default_place, default_location_name (also alongside the in-person setting),
// location_name, default_venue, default_address and default_location_text.
// Tried for "In person": default_selected_event_type and default_event_type
// set to IN_PERSON, the form's internal value. The location goes in the
// description so the host can copy it.
// If Facebook changes these, the worst case is an emptier form — nothing breaks.
import { GameNight } from '../utils/storage';
import { stripDiscordMarkup } from './facebookPublisher';

const FACEBOOK_EVENT_CREATE_URL = 'https://www.facebook.com/events/create/';

// Keeps the link comfortably inside a 2000-character Discord message alongside
// the rest of the host's reply. Only the description is ever shortened.
export const MAX_EVENT_LINK_LENGTH = 1500;

// Characters outside the Basic Multilingual Plane (nearly all emoji), plus the
// joiners/selectors that build multi-part emoji.
export function stripEmoji(text: string): string {
  return text
    .replace(/[\u{10000}-\u{10FFFF}️‍⃣]/gu, '')
    .replace(/^[ \t]+/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function buildFacebookEventDescription(gn: GameNight, inviteUrl?: string): string {
  const lines: string[] = [`${gn.date}, ${gn.time}`];
  const location = stripDiscordMarkup(gn.location);
  if (location) lines.push(`Location: ${location}`);
  const description = stripDiscordMarkup(gn.description);
  if (description) lines.push('', description);
  if (gn.link) lines.push('', gn.link);
  if (inviteUrl) lines.push('', `RSVP and see the game lineup on our Discord: ${inviteUrl}`);
  return stripEmoji(lines.join('\n'));
}

// Graph API post IDs are "<pageId>_<postId>"; the form wants just the post part.
function barePostId(postId: string): string {
  return postId.includes('_') ? postId.slice(postId.indexOf('_') + 1) : postId;
}

function toUnixSeconds(iso: string): string {
  return String(Math.floor(new Date(iso).getTime() / 1000));
}

export function buildFacebookEventCreateUrl(gn: GameNight, inviteUrl?: string): string {
  const build = (description: string): string => {
    const params = new URLSearchParams();
    params.set('default_title', stripEmoji(stripDiscordMarkup(gn.title ?? 'Game Night')) || 'Game Night');
    params.set('default_start_time', toUnixSeconds(gn.startTimeISO));
    if (gn.endTimeISO) params.set('default_end_time', toUnixSeconds(gn.endTimeISO));
    params.set('default_description', description);
    if (gn.facebookPhotoId) params.set('default_theme_photo_id', gn.facebookPhotoId);
    if (gn.facebookPostId) {
      params.set('post_id', barePostId(gn.facebookPostId));
      params.set('dialog_entry_point', 'page_intercept_notif');
    }
    return `${FACEBOOK_EVENT_CREATE_URL}?${params.toString()}`;
  };

  const full = buildFacebookEventDescription(gn, inviteUrl);
  let keep = full.length;
  let url = build(full);
  // Trim the description (never the times/photo/post) until the link fits.
  while (url.length > MAX_EVENT_LINK_LENGTH && keep > 0) {
    keep = Math.max(0, keep - 50);
    url = build(keep > 0 ? `${full.slice(0, keep).trimEnd()}…` : '');
  }
  return url;
}

// The end of gn.time ("12:00 PM – 5:00 PM" → "5:00 PM"), already formatted in
// the guild's timezone when the event was created/edited.
export function eventEndTimeLabel(gn: Pick<GameNight, 'time'>): string | null {
  const parts = gn.time.split('–');
  return parts.length === 2 ? parts[1].trim() || null : null;
}

// A line for the host's ephemeral reply, spelling out exactly what the form
// couldn't pre-fill: in person + the location, and the end time.
export function facebookEventLinkLine(gn: GameNight, inviteUrl?: string): string {
  const prefilled = gn.facebookPhotoId ? 'name, start time, details and flyer' : 'name, start time and details';
  const endTime = eventEndTimeLabel(gn);
  const steps = ['choose "In person" and add the location (it\'s in the details to copy)'];
  if (endTime) steps.push(`open "End date and time" and set it to ${endTime}`);
  return `\n📅 [Create a matching Facebook Event](${buildFacebookEventCreateUrl(gn, inviteUrl)}) — the ${prefilled} are filled in. Then ${steps.join(', ')}, and tap Create.`;
}

// For the rare edit after a Facebook Event may already exist: the bot can't
// edit Facebook Events, so the host has to.
export const FACEBOOK_EVENT_EDIT_REMINDER =
  "\nIf you made a Facebook Event for this, update its details on Facebook too — the bot can't edit events.";
