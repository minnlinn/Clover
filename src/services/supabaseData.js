import { supabase } from '../lib/supabase';

const MEDIA_BUCKET = 'clover-media';
const AVATAR_BUCKET = 'clover-avatars';
const PRODUCTION_URL = 'https://clover-one-self.vercel.app';
const SIGNED_URL_SECONDS = 60 * 60;

function client() {
  if (!supabase) throw new Error('Supabase is not configured. Add the VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY variables.');
  return supabase;
}

function check(result, fallback) {
  if (result.error) throw new Error(result.error.message || fallback);
  return result.data;
}

function mapProfile(row, user) {
  return {
    id: row?.id ?? user?.id,
    name: row?.display_name || user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Friend',
    color: row?.leaf_color || '#f49ab5',
    careView: row?.care_view === 'family' ? 'family' : 'simple',
    defaultVisibility: row?.default_diary_visibility === 'shared' ? 'shared' : 'private',
    avatarPath: row?.avatar_path || null,
    largeText: Boolean(row?.large_text),
  };
}

export async function loadProfile(user) {
  const db = client();
  let result = await db.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data) {
    result = await db.from('profiles').upsert({
      id: user.id,
      display_name: user.user_metadata?.display_name || user.email?.split('@')[0] || 'Friend',
    }).select().single();
  }
  const profile = mapProfile(check(result, 'Could not load your profile.'), user);
  profile.avatarUrl = profile.avatarPath ? await signedUrl(profile.avatarPath, AVATAR_BUCKET) : null;
  return profile;
}

export async function saveProfile(userId, profile) {
  const row = check(await client().from('profiles').upsert({
    id: userId,
    display_name: profile.name.trim() || 'Friend',
    leaf_color: profile.color,
    care_view: profile.careView === 'family' ? 'family' : 'simple',
    default_diary_visibility: profile.defaultVisibility === 'shared' ? 'shared' : 'private',
    large_text: Boolean(profile.largeText),
    avatar_path: profile.avatarPath || null,
  }).select().single(), 'Could not save your profile.');
  return mapProfile(row, { id: userId });
}

async function signedUrl(path, bucket = MEDIA_BUCKET) {
  if (!path) return null;
  const { data, error } = await client().storage.from(bucket).createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error) return null;
  return data?.signedUrl ?? null;
}

async function hydrateEntries(rows) {
  const ids = rows.map(row => row.id);
  if (!ids.length) return [];
  const [mediaResult, shareResult] = await Promise.all([
    client().from('diary_media').select('*').in('entry_id', ids).order('sort_order'),
    client().from('diary_entry_shares').select('entry_id, circle_id').in('entry_id', ids),
  ]);
  const mediaRows = check(mediaResult, 'Could not load diary media.');
  const shareRows = check(shareResult, 'Could not load diary sharing.');
  const media = await Promise.all(mediaRows.map(async row => ({
    ...row,
    url: await signedUrl(row.storage_path),
  })));
  const mediaByEntry = new Map();
  const sharesByEntry = new Map();
  media.forEach(item => {
    const list = mediaByEntry.get(item.entry_id) ?? [];
    list.push(item);
    mediaByEntry.set(item.entry_id, list);
  });
  shareRows.forEach(item => {
    const list = sharesByEntry.get(item.entry_id) ?? [];
    list.push(item.circle_id);
    sharesByEntry.set(item.entry_id, list);
  });

  return rows.map(row => {
    const entryMedia = mediaByEntry.get(row.id) ?? [];
    const photo = entryMedia.find(item => item.media_type === 'photo');
    const voice = entryMedia.find(item => item.media_type === 'voice');
    return {
      id: row.id,
      ownerId: row.owner_id,
      title: row.title,
      caption: row.caption,
      date: row.entry_date,
      visibility: row.visibility,
      type: row.entry_type,
      circleId: row.circle_id,
      circleIds: [...new Set([row.circle_id, ...(sharesByEntry.get(row.id) ?? [])].filter(Boolean))],
      image: photo?.url || null,
      audio: voice?.url || null,
      media: entryMedia,
    };
  });
}

export async function loadEntries() {
  const rows = check(await client().from('diary_entries').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }), 'Could not load your diary.');
  return hydrateEntries(rows);
}

function dataUrlToBlob(value) {
  if (value instanceof Blob) return value;
  if (typeof value !== 'string' || !value.startsWith('data:')) return null;
  const [header, encoded] = value.split(',');
  const binary = atob(encoded);
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
  return new Blob([bytes], { type: header.match(/data:(.*?);/)?.[1] || 'image/jpeg' });
}

async function uploadEntryMedia(userId, entryId, kind, value) {
  const blob = dataUrlToBlob(value);
  if (!blob) return null;
  const extension = kind === 'photo' ? 'jpg' : 'webm';
  const path = `${userId}/entries/${entryId}/${kind}-${crypto.randomUUID()}.${extension}`;
  check(await client().storage.from(MEDIA_BUCKET).upload(path, blob, {
    contentType: blob.type || (kind === 'photo' ? 'image/jpeg' : 'audio/webm'),
    upsert: false,
  }), 'Could not upload this file.');
  check(await client().from('diary_media').insert({
    entry_id: entryId,
    owner_id: userId,
    storage_path: path,
    media_type: kind,
    mime_type: blob.type || (kind === 'photo' ? 'image/jpeg' : 'audio/webm'),
  }), 'Could not save file metadata.');
  return path;
}

export async function saveEntry(userId, entry) {
  const row = {
    owner_id: userId,
    circle_id: entry.visibility === 'shared' ? entry.circleId || null : null,
    title: entry.title.trim(),
    caption: entry.caption?.trim() || '',
    entry_date: entry.date,
    visibility: entry.visibility === 'shared' ? 'shared' : 'private',
    entry_type: entry.type || (entry.image ? 'photo' : entry.audio ? 'voice' : 'text'),
  };
  let saved;
  if (entry.id) {
    saved = check(await client().from('diary_entries').update(row).eq('id', entry.id).select().single(), 'Could not update this diary entry.');
  } else {
    saved = check(await client().from('diary_entries').insert(row).select().single(), 'Could not save this diary entry.');
  }
  try {
    if (row.visibility === 'shared' && row.circle_id) {
      await saveDiaryEntryShare(userId, saved.id, row.circle_id);
    }
    if (!entry.id) {
      await uploadEntryMedia(userId, saved.id, 'photo', entry.image);
      await uploadEntryMedia(userId, saved.id, 'voice', entry.audioBlob || entry.audio);
    }
  } catch (error) {
    if (!entry.id) await client().from('diary_entries').delete().eq('id', saved.id);
    throw error;
  }
  return (await loadEntries()).find(item => item.id === saved.id);
}

export async function saveDiaryEntryShare(userId, entryId, circleId) {
  check(await client().from('diary_entry_shares').upsert({ entry_id: entryId, circle_id: circleId, shared_by: userId }, { onConflict: 'entry_id,circle_id' }), 'Could not share this diary entry.');
}

export async function deleteEntry(entryId) {
  const media = check(await client().from('diary_media').select('storage_path').eq('entry_id', entryId), 'Could not load diary media.');
  if (media.length) await client().storage.from(MEDIA_BUCKET).remove(media.map(item => item.storage_path));
  check(await client().from('diary_entries').delete().eq('id', entryId), 'Could not delete this diary entry.');
}

export async function loadAppointments() {
  const rows = check(await client().from('appointments').select('*').order('appointment_date').order('appointment_time'), 'Could not load appointments.');
  return rows.map(row => ({
    id: row.id,
    title: row.title,
    forName: row.for_name,
    with: row.with_person,
    location: row.location,
    date: row.appointment_date,
    time: row.appointment_time?.slice(0, 5) || '',
    reminder: row.reminder,
    circleId: row.circle_id,
    addedBy: row.created_by,
  }));
}

export async function saveAppointment(userId, appointment) {
  const row = {
    circle_id: appointment.circleId || null,
    title: appointment.title.trim(),
    for_name: appointment.forName?.trim() || '',
    with_person: appointment.with?.trim() || '',
    location: appointment.location?.trim() || '',
    appointment_date: appointment.date,
    appointment_time: appointment.time || null,
    reminder: appointment.reminder || '1 day before',
    created_by: appointment.id ? undefined : userId,
  };
  delete row.created_by;
  let result;
  if (appointment.id) {
    result = await client().from('appointments').update(row).eq('id', appointment.id).select().single();
  } else {
    result = await client().from('appointments').insert({ ...row, owner_id: userId, created_by: userId }).select().single();
  }
  return check(result, 'Could not save this appointment.');
}

export async function deleteAppointment(appointmentId) {
  check(await client().from('appointments').delete().eq('id', appointmentId), 'Could not delete this appointment.');
}

async function loadCircleRows() {
  const db = client();
  const circles = check(await db.from('circles').select('*').order('created_at'), 'Could not load your circles.');
  if (!circles.length) return [];
  const memberships = check(await db.from('circle_members').select('circle_id, profile_id, role, joined_at').in('circle_id', circles.map(circle => circle.id)), 'Could not load circle members.');
  const profileIds = [...new Set(memberships.map(member => member.profile_id))];
  const profiles = profileIds.length
    ? check(await db.from('profiles').select('id, display_name, leaf_color').in('id', profileIds), 'Could not load circle profiles.')
    : [];
  const byId = new Map(profiles.map(profile => [profile.id, profile]));
  return circles.map(circle => {
    const members = memberships.filter(member => member.circle_id === circle.id).map(member => ({
      id: member.profile_id,
      name: byId.get(member.profile_id)?.display_name || 'Clover member',
      color: byId.get(member.profile_id)?.leaf_color || '#f49ab5',
      role: member.role,
    }));
    return {
      id: circle.id,
      name: circle.name,
      subtitle: circle.subtitle,
      members,
    };
  });
}

export const loadCircles = loadCircleRows;

export async function createCircle(userId, name) {
  check(await client().from('circles').insert({ created_by: userId, name: name.trim() }).select().single(), 'Could not create this circle.');
  return loadCircleRows();
}

export async function inviteToCircle(circleId, email) {
  const data = check(await client().rpc('create_circle_invitation', { p_circle_id: circleId, p_email: email.trim() }), 'Could not create this invitation.');
  const invitation = Array.isArray(data) ? data[0] : data;
  return {
    token: invitation.token,
    code: invitation.code,
    expiresAt: invitation.expires_at,
    url: `${PRODUCTION_URL}/groups?invite=${encodeURIComponent(invitation.token)}`,
  };
}

export async function acceptInvitation(token) {
  return check(await client().rpc('accept_circle_invitation', { p_token: token }), 'Could not accept this invitation.');
}

export async function acceptInvitationCode(code) {
  const circleId = check(await client().rpc('accept_circle_invitation_code', { p_code: code.trim() }), 'Could not accept this invitation code.');
  if (!circleId) throw new Error('This invitation code is invalid, expired, locked, or belongs to another email address.');
  return circleId;
}

export async function respondToInvitation(invitationId, accept) {
  return check(await client().rpc('respond_to_circle_invitation', { p_invitation_id: invitationId, p_accept: accept }), 'Could not respond to this invitation.');
}

function mapNotification(row) {
  return {
    id: row.id,
    kind: row.kind,
    payload: row.payload || {},
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

export async function loadNotifications() {
  const rows = check(await client().from('notifications').select('*').order('created_at', { ascending: false }).limit(100), 'Could not load notifications.');
  return rows.map(mapNotification);
}

export async function markNotificationRead(notificationId) {
  check(await client().from('notifications').update({ read_at: new Date().toISOString() }).eq('id', notificationId), 'Could not update this notification.');
}

export async function dismissNotification(notificationId) {
  check(await client().from('notifications').delete().eq('id', notificationId), 'Could not dismiss this notification.');
}

export function subscribeToNotifications(profileId, onNotification) {
  const channel = client().channel(`clover-notifications-${profileId}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'notifications', filter: `profile_id=eq.${profileId}`,
    }, payload => onNotification(mapNotification(payload.new)))
    .subscribe();
  return () => { client().removeChannel(channel); };
}

function mapMessage(row, profiles, entries) {
  const sender = profiles.get(row.sender_id);
  return {
    id: row.id,
    circleId: row.circle_id,
    senderId: row.sender_id,
    senderName: sender?.display_name || 'Clover member',
    body: row.body,
    type: row.message_type || 'text',
    diaryEntry: entries.get(row.diary_entry_id) || null,
    createdAt: row.created_at,
  };
}

async function hydrateMessages(rows) {
  const profileIds = [...new Set(rows.map(row => row.sender_id))];
  const profiles = profileIds.length
    ? check(await client().from('profiles').select('id, display_name').in('id', profileIds), 'Could not load chat members.')
    : [];
  const entryIds = [...new Set(rows.map(row => row.diary_entry_id).filter(Boolean))];
  const entryRows = entryIds.length
    ? check(await client().from('diary_entries').select('*').in('id', entryIds), 'Could not load shared diary links.')
    : [];
  const entries = new Map((await hydrateEntries(entryRows)).map(entry => [entry.id, entry]));
  return rows.map(row => mapMessage(row, new Map(profiles.map(profile => [profile.id, profile])), entries));
}

export async function loadCircleMessages(circleId) {
  const rows = check(await client().from('circle_messages').select('*').eq('circle_id', circleId).order('created_at', { ascending: true }).limit(200), 'Could not load this Clover chat.');
  return hydrateMessages(rows);
}

export async function sendCircleMessage(profileId, circleId, body) {
  const row = check(await client().from('circle_messages').insert({ circle_id: circleId, sender_id: profileId, body: body.trim(), message_type: 'text' }).select().single(), 'Could not send this message.');
  const messages = await hydrateMessages([row]);
  return messages[0];
}

export async function sendDiaryMessage(profileId, circleId, entryId) {
  const row = check(await client().from('circle_messages').insert({ circle_id: circleId, sender_id: profileId, body: '', message_type: 'diary', diary_entry_id: entryId }).select().single(), 'Could not share this diary entry in chat.');
  const messages = await hydrateMessages([row]);
  return messages[0];
}

export async function markCircleMessagesRead(profileId, messageIds) {
  if (!messageIds.length) return;
  check(await client().from('circle_message_reads').upsert(messageIds.map(messageId => ({ message_id: messageId, profile_id: profileId })), { onConflict: 'message_id,profile_id' }), 'Could not update chat status.');
}

export function subscribeToCircleMessages(circleId, onMessage) {
  const channel = client().channel(`clover-chat-${circleId}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'circle_messages', filter: `circle_id=eq.${circleId}`,
    }, async payload => {
      const messages = await hydrateMessages([payload.new]);
      if (messages[0]) onMessage(messages[0]);
    })
    .subscribe();
  return () => { client().removeChannel(channel); };
}

export async function loadReminders() {
  const rows = check(await client().from('reminders').select('*').order('due_on').order('due_at'), 'Could not load reminders.');
  return rows.map(row => ({ id: row.id, title: row.title, date: row.due_on, time: row.due_at?.slice(0, 5) || '', done: Boolean(row.completed_at), circleId: row.circle_id }));
}

export async function saveReminder(userId, reminder) {
  const row = { owner_id: userId, circle_id: reminder.circleId || null, title: reminder.title.trim(), due_on: reminder.date, due_at: reminder.time || null };
  if (reminder.id) {
    check(await client().from('reminders').update(row).eq('id', reminder.id), 'Could not save this reminder.');
  } else {
    check(await client().from('reminders').insert(row), 'Could not save this reminder.');
  }
}

export async function toggleReminder(reminder) {
  check(await client().from('reminders').update({ completed_at: reminder.done ? null : new Date().toISOString() }).eq('id', reminder.id), 'Could not update this reminder.');
}

export async function loadCheckIns() {
  return check(await client().from('check_ins').select('*').order('checked_on', { ascending: false }), 'Could not load check-ins.');
}

export async function setCheckIn(profileId, circleId, place, checkedOn) {
  const query = client().from('check_ins').select('id').eq('profile_id', profileId).eq('checked_on', checkedOn);
  const existing = check(await query.maybeSingle(), 'Could not load today’s check-in.');
  if (existing) {
    check(await client().from('check_ins').delete().eq('id', existing.id), 'Could not undo this check-in.');
    return null;
  }
  return check(await client().from('check_ins').insert({ profile_id: profileId, circle_id: circleId || null, checked_on: checkedOn, place: place.trim() }).select().single(), 'Could not save this check-in.');
}

export async function loadLocationShares() {
  return check(await client().from('location_shares').select('*').gt('expires_at', new Date().toISOString()), 'Could not load shared locations.');
}

export async function saveLocationShare(profileId, circleId, position) {
  return check(await client().from('location_shares').upsert({
    profile_id: profileId,
    circle_id: circleId,
    latitude: position.latitude,
    longitude: position.longitude,
    accuracy: position.accuracy,
    shared_at: new Date(position.timestamp).toISOString(),
    expires_at: new Date(position.timestamp + 60 * 60 * 1000).toISOString(),
  }, { onConflict: 'circle_id,profile_id' }).select().single(), 'Could not share your location.');
}

export async function stopLocationShare(profileId, circleId) {
  check(await client().from('location_shares').delete().eq('profile_id', profileId).eq('circle_id', circleId), 'Could not stop location sharing.');
}

export async function loadGameProgress() {
  const [players, wins] = await Promise.all([
    client().from('game_players').select('*').order('created_at'),
    client().from('game_wins').select('*').order('completed_on'),
  ]);
  return {
    players: check(players, 'Could not load game players.').map(row => ({ id: row.id, name: row.name })),
    wins: check(wins, 'Could not load game progress.').map(row => ({ id: row.id, playerId: row.player_id, difficulty: String(row.difficulty), day: row.completed_on })),
  };
}

export async function addGamePlayer(ownerId, name) {
  return check(await client().from('game_players').insert({ owner_id: ownerId, name: name.trim() }).select().single(), 'Could not save this player.');
}

export async function recordGameWin(ownerId, win, points) {
  return check(await client().from('game_wins').insert({ id: win.id, owner_id: ownerId, player_id: win.playerId, difficulty: Number(win.difficulty), completed_on: win.day, points }).select().single(), 'Could not save this game result.');
}

export async function uploadAvatar(userId, file) {
  const path = `${userId}/avatar/${crypto.randomUUID()}.jpg`;
  check(await client().storage.from(AVATAR_BUCKET).upload(path, file, { contentType: 'image/jpeg', upsert: false }), 'Could not upload your profile photo.');
  check(await client().from('profiles').update({ avatar_path: path }).eq('id', userId), 'Could not save your profile photo.');
  return { path, url: await signedUrl(path, AVATAR_BUCKET) };
}

export async function removeAvatar(userId, path) {
  if (path) await client().storage.from(AVATAR_BUCKET).remove([path]);
  check(await client().from('profiles').update({ avatar_path: null }).eq('id', userId), 'Could not remove your profile photo.');
}

export async function resetPassword(email) {
  const redirectTo = `${window.location.origin}/auth?mode=update-password`;
  check(await client().auth.resetPasswordForEmail(email, { redirectTo }), 'Could not send the password reset email.');
}

export async function updatePassword(password) {
  check(await client().auth.updateUser({ password }), 'Could not update your password.');
}
