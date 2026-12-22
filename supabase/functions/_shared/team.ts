// 16 Dec 2026 (Hakan, via Mark; Mark: "look at slack and build an exact system we can use for things like this. end to end").
// Team: AMA's own Slack inside AMA OS. Channels (public or private), direct messages (one to one or a small group), threads, @mentions
// (a person, or @channel), emoji reactions, files and photos, pins, saved items, search, unread counts, mute and star; and projects
// (a channel with a task list: owners, due dates, status, sections, checklists, comments, progress) for work like the 45 year
// anniversary. People are staff (key "s:<email>") or guests who aren't staff ("g:<id>"), who open Team from a private link.
// Phone alerts (AMA OS push, never a text or email) go to staff for a direct message, an @mention, @channel, or a reply in a thread
// they're in, unless they muted that conversation. Nothing is ever deleted outright: a removed message shows "This message was deleted".
import { safeName, sniffMime } from "./filesafe.ts";
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
export type Who = { key: string; name: string; first: string; guest: boolean; mgmt: boolean };
const s = (v: unknown) => String(v ?? "");
const MAX_FILE = 8 * 1024 * 1024, MAX_BODY = 12000;
const MGMT = ["mark", "hakan", "sarah", "tate"];
export const staffKey = (email: string) => "s:" + email.toLowerCase();
const firstOf = (n: string) => n.trim().split(/\s+/)[0].toLowerCase();

// ---------- people
async function people(): Promise<Map<string, { key: string; name: string; first: string; guest: boolean; note?: string; active: boolean }>> {
  const m = new Map();
  for (const r of await sql`select email, name, active from ama_os.staff`) m.set(staffKey(s(r.email)), { key: staffKey(s(r.email)), name: s(r.name), first: firstOf(s(r.name)), guest: false, active: !!r.active });
  for (const r of await sql`select id, name, note, revoked_at from ama_os.team_guests`) m.set("g:" + r.id, { key: "g:" + r.id, name: s(r.name), first: firstOf(s(r.name)), guest: true, note: s(r.note), active: !r.revoked_at });
  return m;
}
async function isMember(who: Who, ch: string) { return (await sql`select role from ama_os.team_members where channel_id = ${ch} and member = ${who.key}`)[0]?.role as string | undefined; }
async function chanRow(ch: string) { return (await sql`select * from ama_os.team_channels where id = ${ch}`)[0]; }
/** May this person read the channel? Members always; staff may read (and join) a public channel. */
async function canRead(who: Who, ch: string) {
  const c = await chanRow(ch); if (!c) return null;
  if (await isMember(who, ch)) return c;
  if (!who.guest && !c.private && c.kind !== "dm") return c;
  return null;
}
async function canManage(who: Who, ch: string) { return who.mgmt || (await isMember(who, ch)) === "owner"; }

// ---------- first use: #general for every staff member and the 45 year anniversary project (Mark, 16 Dec 2026)
async function seed(who: Who) {
  if ((await sql`select 1 from ama_os.cache where key = 'team_seeded'`).length) return;
  await sql`insert into ama_os.cache (key, data, at) values ('team_seeded', '{}'::jsonb, now()) on conflict (key) do nothing`;
  const staff = await sql`select email, name from ama_os.staff where active order by name`;
  const g = (await sql`insert into ama_os.team_channels (kind, name, topic, about, private, created_by) values ('channel', 'general', 'Everyone at AMA', 'News and questions for the whole team.', false, ${who.key}) returning id`)[0].id;
  for (const r of staff) await sql`insert into ama_os.team_members (channel_id, member, role) values (${g}, ${staffKey(s(r.email))}, ${firstOf(s(r.name)) === "mark" ? "owner" : "member"}) on conflict do nothing`;
  const team = ["laurie", "mark", "hakan", "sarah", "ridvan", "busra", "phu"];
  const p = (await sql`insert into ama_os.team_channels (kind, name, topic, about, private, created_by) values ('project', '45 year anniversary', 'Planning AMA''s 45 year celebrations', 'Everything for the 45 year anniversary: who is doing what, by when, and how it is going.', true, ${who.key}) returning id`)[0].id;
  for (const r of staff) { const f = firstOf(s(r.name)); if (team.includes(f)) await sql`insert into ama_os.team_members (channel_id, member, role) values (${p}, ${staffKey(s(r.email))}, ${f === "mark" || f === "hakan" ? "owner" : "member"}) on conflict do nothing`; }
  if (!team.includes(who.first)) await sql`insert into ama_os.team_members (channel_id, member, role) values (${p}, ${who.key}, 'owner') on conflict do nothing`;
  await sql`insert into ama_os.team_messages (channel_id, author, author_name, body, kind) values (${p}, ${who.key}, ${who.name}, 'Project started. Add tasks, give each one an owner and a due date, and tick them off as they are done.', 'event')`;
}

// ---------- the sidebar: every conversation I'm in (and public channels I could join), with unread counts
async function sidebar(who: Who) {
  const rows = await sql`
    select c.id, c.kind, c.name, c.topic, c.private, c.due, c.status, c.last_at, c.archived_at, m.role, m.read_at, m.muted, m.starred,
      (select count(*) from ama_os.team_messages x where x.channel_id = c.id and x.parent_id is null and x.task_id is null and x.deleted_at is null and x.created_at > m.read_at and x.author <> ${who.key})::int as unread,
      (select count(*) from ama_os.team_messages x where x.channel_id = c.id and x.deleted_at is null and x.created_at > m.read_at and x.author <> ${who.key} and (${who.key} = any(x.mentions) or ('@channel' = any(x.mentions) and not m.muted)))::int as mentions,
      (select array_agg(member) from ama_os.team_members y where y.channel_id = c.id) as members,
      (select json_build_object('b', left(x.body, 140), 'by', x.author, 'k', x.kind, 'f', exists (select 1 from ama_os.team_files f where f.message_id = x.id)) from ama_os.team_messages x
        where x.channel_id = c.id and x.parent_id is null and x.task_id is null and x.deleted_at is null order by x.created_at desc limit 1) as lastm
    from ama_os.team_members m join ama_os.team_channels c on c.id = m.channel_id where m.member = ${who.key} and c.archived_at is null order by c.last_at desc`;
  const P = await people();
  const out = rows.map((r) => { const mem = ((r.members as string[]) ?? []);
    const others = mem.filter((k) => k !== who.key);
    return { id: r.id, kind: r.kind, name: r.kind === "dm" ? (others.map((k) => P.get(k)?.name ?? "Someone").join(", ") || who.name + " (you)") : r.name, topic: r.topic, private: r.private, due: r.due, status: r.status,
      last_at: r.last_at, role: r.role, muted: r.muted, starred: r.starred, unread: r.unread, mentions: r.kind === "dm" ? r.unread : r.mentions, last: r.lastm ?? null, n: mem.length, members: mem, guests: mem.filter((k) => k.startsWith("g:")).length }; });
  // tasks to do, for the projects list and "My tasks"
  const mine = (await sql`select count(*)::int as n from ama_os.team_tasks t join ama_os.team_members m on m.channel_id = t.channel_id and m.member = ${who.key} where t.owner = ${who.key} and t.status <> 'done' and t.archived_at is null`)[0].n;
  const prog = await sql`select channel_id, count(*)::int as n, count(*) filter (where status = 'done')::int as done from ama_os.team_tasks where archived_at is null and channel_id in (select channel_id from ama_os.team_members where member = ${who.key}) group by channel_id`;
  for (const c of out) { const p = prog.find((x) => x.channel_id === c.id); (c as Row).tasks = p ? p.n : 0; (c as Row).done = p ? p.done : 0; }
  return { chans: out, myTasks: mine };
}

// ---------- messages
async function decorate(who: Who, rows: Row[]) {
  if (!rows.length) return [];
  const ids = rows.map((r) => Number(r.id));
  const [rx, files, reps, saved] = await Promise.all([
    sql`select message_id, emoji, array_agg(member order by at) as who from ama_os.team_reactions where message_id in ${sql(ids)} group by message_id, emoji order by min(at)`,
    sql`select id, message_id, name, mime, size from ama_os.team_files where message_id in ${sql(ids)} order by at`,
    sql`select parent_id, count(*)::int as n, max(created_at) as last_at, array_agg(distinct author) as who from ama_os.team_messages where parent_id in ${sql(ids)} and deleted_at is null group by parent_id`,
    sql`select message_id from ama_os.team_saved where member = ${who.key} and message_id in ${sql(ids)}`]);
  return rows.map((r) => { const id = Number(r.id), rep = reps.find((x) => Number(x.parent_id) === id);
    return { id, ch: r.channel_id, parent: r.parent_id ? Number(r.parent_id) : null, task: r.task_id ? Number(r.task_id) : null, by: r.author, byName: r.author_name,
      body: r.deleted_at ? "" : r.body, deleted: !!r.deleted_at, at: r.created_at, edited: r.edited_at, kind: r.kind, also: r.also_channel, pinned: !!r.pinned_at, pinnedBy: r.pinned_by,
      mentions: r.mentions, saved: saved.some((x) => Number(x.message_id) === id),
      rx: rx.filter((x) => Number(x.message_id) === id).map((x) => ({ e: x.emoji, who: x.who })),
      files: r.deleted_at ? [] : files.filter((x) => Number(x.message_id) === id).map((x) => ({ id: x.id, name: x.name, mime: x.mime, size: x.size })),
      replies: rep ? rep.n : 0, replyAt: rep ? rep.last_at : null, replyWho: rep ? rep.who : [] }; });
}
const ALLOWED_RX = /^[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}‍️+\-a-z_0-9]{1,24}$/u;

function mentionsIn(body: string) {
  const out = new Set<string>();
  for (const m of body.matchAll(/<@((?:s:[^>\s]+)|(?:g:[0-9a-f-]{36}))>/g)) out.add(m[1]);
  if (/(^|\s)@(channel|here|everyone)\b/i.test(body)) out.add("@channel");
  return [...out];
}

async function alert(who: Who, ch: Row, msg: { id: number; body: string; parent: number | null; mentions: string[]; task?: number | null }) {
  try {
    const mem = await sql`select member, muted from ama_os.team_members where channel_id = ${s(ch.id)}`;
    const P = await people(), to = new Set<string>();
    for (const m of mem) { const k = s(m.member); if (k === who.key || !k.startsWith("s:")) continue;
      if (ch.kind === "dm" && !m.muted) to.add(k);
      if (msg.mentions.includes(k)) to.add(k);
      if (msg.mentions.includes("@channel") && !m.muted) to.add(k); }
    if (msg.parent) for (const r of await sql`select distinct author from ama_os.team_messages where (id = ${msg.parent} or parent_id = ${msg.parent}) and deleted_at is null`) { const k = s(r.author); const mm = mem.find((x) => x.member === k); if (k !== who.key && k.startsWith("s:") && mm && !mm.muted) to.add(k); }
    if (msg.task) { const t = (await sql`select owner from ama_os.team_tasks where id = ${msg.task}`)[0]; if (t && s(t.owner).startsWith("s:") && t.owner !== who.key) to.add(s(t.owner)); }
    const firsts = [...to].map((k) => P.get(k)?.first).filter(Boolean) as string[]; if (!firsts.length) return;
    const where = ch.kind === "dm" ? "" : (ch.kind === "project" ? " in " : " in #") + s(ch.name);
    const text = plain(msg.body, P).slice(0, 200) || "Sent a file";
    const { notify } = await import("./push.ts");
    await notify(firsts, { title: who.name.split(" ")[0] + where, body: text, url: "/#/team?c=" + ch.id + (msg.parent ? "&t=" + msg.parent : ""), tag: "team-" + ch.id });
  } catch (e) { console.log("team alert: " + String((e as Error).message ?? e).slice(0, 120)); }
}
/** The message as plain text (for alerts and search results): mentions become @Name, formatting marks dropped. */
function plain(body: string, P: Map<string, { name: string }>) { return body.replace(/<@([^>]+)>/g, (_, k) => "@" + (P.get(k)?.name.split(" ")[0] ?? "someone")).replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim(); }

async function saveFiles(who: Who, ch: string, mid: number | null, task: number | null, files: unknown) {
  const list = Array.isArray(files) ? files.slice(0, 10) as Row[] : [];
  for (const f of list) { // 22 Dec 2026 (security review H4): the type is read from the file itself, never from the browser
    const b64 = s(f.data).replace(/^data:[^,]*,/, ""); if (!b64) continue;
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); if (bytes.length > MAX_FILE) throw new Error(s(f.name) + " is over 8 MB.");
    await sql`insert into ama_os.team_files (channel_id, message_id, task_id, name, mime, size, data, by_member) values (${ch}, ${mid}, ${task}, ${safeName(s(f.name))}, ${sniffMime(bytes)}, ${bytes.length}, ${bytes}, ${who.key})`;
  }
  return list.length;
}

async function event(ch: string, who: Who, body: string) {
  await sql`insert into ama_os.team_messages (channel_id, author, author_name, body, kind) values (${ch}, ${who.key}, ${who.name}, ${body}, 'event')`;
  await sql`update ama_os.team_channels set last_at = now() where id = ${ch}`;
}

// ---------- tasks
async function taskList(ch: string) {
  const t = await sql`select t.*, (select count(*)::int from ama_os.team_messages m where m.task_id = t.id and m.deleted_at is null) as comments,
      (select count(*)::int from ama_os.team_files f where f.task_id = t.id) as nfiles from ama_os.team_tasks t where t.channel_id = ${ch} and t.archived_at is null order by t.sort, t.id`;
  const sub = t.length ? await sql`select * from ama_os.team_subtasks where task_id in ${sql(t.map((x) => Number(x.id)))} order by sort, id` : [];
  return t.map((x) => ({ id: Number(x.id), ch: x.channel_id, section: x.section, title: x.title, notes: x.notes, owner: x.owner, status: x.status, priority: x.priority, due: x.due ? s(x.due).slice(0, 10) : "",
    created_by: x.created_by, created_at: x.created_at, done_at: x.done_at, done_by: x.done_by, fam: x.fam_key ? { key: s(x.fam_key), name: s(x.fam_name) } : null, dep: { on: !!x.dep_on, shift: s(x.dep_shift), at: x.dep_at, err: s(x.dep_err) }, comments: x.comments, nfiles: x.nfiles, sort: x.sort,
    subs: sub.filter((y) => Number(y.task_id) === Number(x.id)).map((y) => ({ id: Number(y.id), title: y.title, done: y.done })) }));
}
const dateOk = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(s(v)) ? s(v) : null;
const STATUS = ["todo", "doing", "blocked", "done"], PRI = ["", "low", "high", "urgent"];
const SL: Record<string, string> = { todo: "To do", doing: "In progress", blocked: "Stuck", done: "Done" };

// ---------- the API (staff through amaos-dash act "team"; guests through amaos-team with their private link)
export async function teamApi(who: Who, b: Row): Promise<Row> {
  const op = s(b.op), P = () => people();
  const need = async (ch: string) => { const c = await canRead(who, ch); if (!c) throw new Error("You're not in that conversation."); return c; };
  const mine = async (ch: string) => { if (!(await isMember(who, ch))) throw new Error("Join the channel first."); };
  const staffOnly = () => { if (who.guest) throw new Error("Only AMA staff can do that."); };

  if (op === "boot") {
    if (!who.guest) await seed(who);
    const sb = await sidebar(who), Pm = await P();
    const shareKeys = new Set<string>(); for (const c of sb.chans) for (const k of c.members) shareKeys.add(k);
    const ppl = [...Pm.values()].filter((p) => p.active && (!who.guest || shareKeys.has(p.key))).map((p) => ({ key: p.key, name: p.name, guest: p.guest, note: p.note ?? "" }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { ok: true, me: { key: who.key, name: who.name, guest: who.guest, mgmt: who.mgmt }, ...sb, people: ppl };
  }
  if (op === "browse") { staffOnly(); // public channels to join
    const r = await sql`select c.id, c.kind, c.name, c.topic, c.about, (select count(*)::int from ama_os.team_members m where m.channel_id = c.id) as n,
        exists (select 1 from ama_os.team_members m where m.channel_id = c.id and m.member = ${who.key}) as joined
      from ama_os.team_channels c where c.kind <> 'dm' and c.archived_at is null and (not c.private or exists (select 1 from ama_os.team_members m where m.channel_id = c.id and m.member = ${who.key})) order by c.name`;
    const arch = who.mgmt ? await sql`select id, kind, name, archived_at from ama_os.team_channels where archived_at is not null and kind <> 'dm' order by archived_at desc limit 50` : [];
    return { ok: true, list: r, archived: arch };
  }
  if (op === "msgs") {
    const ch = s(b.ch), c = await need(ch), lim = Math.min(80, Number(b.limit) || 50);
    const rows = b.before ? await sql`select * from ama_os.team_messages where channel_id = ${ch} and (parent_id is null or also_channel) and task_id is null and id < ${Number(b.before)} order by id desc limit ${lim}`
      : b.after ? await sql`select * from ama_os.team_messages where channel_id = ${ch} and (parent_id is null or also_channel) and task_id is null and id > ${Number(b.after)} order by id desc limit 200`
      : await sql`select * from ama_os.team_messages where channel_id = ${ch} and (parent_id is null or also_channel) and task_id is null order by id desc limit ${lim}`;
    const m = await isMember(who, ch);
    const readAt = m ? (await sql`select read_at from ama_os.team_members where channel_id = ${ch} and member = ${who.key}`)[0]?.read_at : null;
    if (m && !b.peek) await sql`update ama_os.team_members set read_at = now() where channel_id = ${ch} and member = ${who.key}`;
    const msgs = (await decorate(who, rows.reverse() as Row[]));
    // changes to messages already on screen (edits, reactions, replies, deletes) since the last look
    const touched = b.after && b.since ? await decorate(who, await sql`select m.* from ama_os.team_messages m where m.channel_id = ${ch} and m.parent_id is null and m.task_id is null and m.id <= ${Number(b.after)} and m.id >= ${Number(b.from) || 0}
        and (m.edited_at > ${s(b.since)} or m.deleted_at > ${s(b.since)} or m.pinned_at > ${s(b.since)} or exists (select 1 from ama_os.team_reactions r where r.message_id = m.id and r.at > ${s(b.since)})
          or exists (select 1 from ama_os.team_messages t where t.parent_id = m.id and t.created_at > ${s(b.since)}) or ${!!b.full})` as Row[]) : [];
    const mem = await sql`select member, role from ama_os.team_members where channel_id = ${ch}`;
    return { ok: true, chan: { id: c.id, kind: c.kind, name: c.name, topic: c.topic, about: c.about, private: c.private, due: c.due ? s(c.due).slice(0, 10) : "", status: c.status, created_by: c.created_by, created_at: c.created_at, archived: !!c.archived_at },
      joined: !!m, role: m ?? "", readAt, members: mem.map((x) => ({ key: x.member, role: x.role })), msgs, touched, more: rows.length === lim, now: new Date().toISOString() };
  }
  if (op === "thread") {
    const p = (await sql`select * from ama_os.team_messages where id = ${Number(b.id)}`)[0]; if (!p) return { ok: false, error: "That message has gone." };
    await need(s(p.channel_id));
    const reps = await sql`select * from ama_os.team_messages where parent_id = ${Number(b.id)} order by id`;
    return { ok: true, parent: (await decorate(who, [p as Row]))[0], replies: await decorate(who, reps as Row[]) };
  }
  if (op === "post") {
    const ch = s(b.ch), c = await need(ch); await mine(ch);
    if (c.archived_at) return { ok: false, error: "This channel is archived." };
    const body = s(b.body).replace(/\r/g, "").trim().slice(0, MAX_BODY), hasFiles = Array.isArray(b.files) && (b.files as unknown[]).length > 0;
    if (!body && !hasFiles) return { ok: false, error: "Type a message first." };
    let parent = b.parent ? Number(b.parent) : null; const task = b.task ? Number(b.task) : null;
    if (parent) { const pr = (await sql`select channel_id, parent_id from ama_os.team_messages where id = ${parent}`)[0]; if (!pr || s(pr.channel_id) !== ch) return { ok: false, error: "That thread has gone." }; if (pr.parent_id) parent = Number(pr.parent_id); }
    if (task && !(await sql`select 1 from ama_os.team_tasks where id = ${task} and channel_id = ${ch}`).length) return { ok: false, error: "That task has gone." };
    const mentions = mentionsIn(body);
    const r = (await sql`insert into ama_os.team_messages (channel_id, parent_id, task_id, author, author_name, body, mentions, also_channel) values (${ch}, ${parent}, ${task}, ${who.key}, ${who.name}, ${body}, ${mentions}, ${!!(parent && b.also)}) returning id, created_at`)[0];
    if (hasFiles) await saveFiles(who, ch, Number(r.id), task, b.files);
    await sql`update ama_os.team_channels set last_at = now() where id = ${ch}`;
    await sql`update ama_os.team_members set read_at = now() where channel_id = ${ch} and member = ${who.key}`;
    await alert(who, c as Row, { id: Number(r.id), body, parent, mentions, task });
    return { ok: true, id: Number(r.id), msg: (await decorate(who, [(await sql`select * from ama_os.team_messages where id = ${r.id}`)[0] as Row]))[0] };
  }
  if (op === "edit" || op === "del") {
    const m = (await sql`select * from ama_os.team_messages where id = ${Number(b.id)}`)[0]; if (!m) return { ok: false, error: "That message has gone." };
    const own = m.author === who.key; if (!own && !(op === "del" && await canManage(who, s(m.channel_id)))) return { ok: false, error: "You can only change your own messages." };
    if (op === "edit") { const body = s(b.body).trim().slice(0, MAX_BODY); if (!body) return { ok: false, error: "A message can't be empty. Delete it instead." };
      await sql`update ama_os.team_messages set body = ${body}, mentions = ${mentionsIn(body)}, edited_at = now() where id = ${m.id}`; }
    else await sql`update ama_os.team_messages set deleted_at = now(), pinned_at = null, pinned_by = null where id = ${m.id}`;
    return { ok: true };
  }
  if (op === "react") {
    const m = (await sql`select channel_id from ama_os.team_messages where id = ${Number(b.id)}`)[0]; if (!m) return { ok: false, error: "That message has gone." };
    await mine(s(m.channel_id)); const e = s(b.e).slice(0, 24); if (!ALLOWED_RX.test(e)) return { ok: false, error: "Pick an emoji." };
    const had = await sql`delete from ama_os.team_reactions where message_id = ${Number(b.id)} and member = ${who.key} and emoji = ${e} returning 1`;
    if (!had.length) await sql`insert into ama_os.team_reactions (message_id, member, emoji) values (${Number(b.id)}, ${who.key}, ${e}) on conflict do nothing`;
    return { ok: true, on: !had.length };
  }
  if (op === "pin") {
    const m = (await sql`select channel_id, pinned_at from ama_os.team_messages where id = ${Number(b.id)}`)[0]; if (!m) return { ok: false, error: "That message has gone." };
    await mine(s(m.channel_id));
    if (m.pinned_at) await sql`update ama_os.team_messages set pinned_at = null, pinned_by = null where id = ${Number(b.id)}`; else await sql`update ama_os.team_messages set pinned_at = now(), pinned_by = ${who.name} where id = ${Number(b.id)}`;
    return { ok: true, on: !m.pinned_at };
  }
  if (op === "pins") { const ch = s(b.ch); await need(ch); return { ok: true, list: await decorate(who, await sql`select * from ama_os.team_messages where channel_id = ${ch} and pinned_at is not null and deleted_at is null order by pinned_at desc` as Row[]) }; }
  if (op === "save") {
    const had = await sql`delete from ama_os.team_saved where member = ${who.key} and message_id = ${Number(b.id)} returning 1`;
    if (!had.length) await sql`insert into ama_os.team_saved (member, message_id) values (${who.key}, ${Number(b.id)}) on conflict do nothing`;
    return { ok: true, on: !had.length };
  }
  if (op === "saved") return { ok: true, list: await decorate(who, await sql`select m.* from ama_os.team_saved v join ama_os.team_messages m on m.id = v.message_id join ama_os.team_members mm on mm.channel_id = m.channel_id and mm.member = ${who.key} where v.member = ${who.key} and m.deleted_at is null order by v.at desc limit 100` as Row[]) };
  if (op === "activity") { // mentions of me and replies in threads I'm in, newest first
    const rows = await sql`select m.* from ama_os.team_messages m join ama_os.team_members mm on mm.channel_id = m.channel_id and mm.member = ${who.key}
      where m.author <> ${who.key} and m.deleted_at is null and m.created_at > now() - interval '60 days' and (${who.key} = any(m.mentions) or ('@channel' = any(m.mentions) and not mm.muted)
        or (m.parent_id is not null and exists (select 1 from ama_os.team_messages t where (t.id = m.parent_id or t.parent_id = m.parent_id) and t.author = ${who.key} and t.created_at < m.created_at))
        or (m.task_id is not null and exists (select 1 from ama_os.team_tasks t where t.id = m.task_id and t.owner = ${who.key})))
      order by m.created_at desc limit 60`;
    const seen = (await sql`select data from ama_os.cache where key = ${"team_act:" + who.key}`)[0]?.data as Row | undefined;
    if (!b.peek) await sql`insert into ama_os.cache (key, data, at) values (${"team_act:" + who.key}, ${sql.json({ at: new Date().toISOString() } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    return { ok: true, list: await decorate(who, rows as Row[]), seenAt: seen?.at ?? null };
  }
  if (op === "search") {
    const q = s(b.q).trim().slice(0, 100); if (q.length < 2) return { ok: true, list: [] };
    const like = "%" + q.replace(/[%_\\]/g, (x) => "\\" + x) + "%";
    const rows = await sql`select m.* from ama_os.team_messages m join ama_os.team_members mm on mm.channel_id = m.channel_id and mm.member = ${who.key}
      where m.deleted_at is null and m.kind = 'msg' and (to_tsvector('english', m.body) @@ websearch_to_tsquery('english', ${q}) or m.body ilike ${like} or m.author_name ilike ${like}) order by m.created_at desc limit 60`;
    const files = await sql`select f.id, f.name, f.mime, f.size, f.at, f.channel_id, f.message_id from ama_os.team_files f join ama_os.team_members mm on mm.channel_id = f.channel_id and mm.member = ${who.key} where f.name ilike ${like} order by f.at desc limit 20`;
    const tasks = await sql`select t.id, t.title, t.status, t.channel_id from ama_os.team_tasks t join ama_os.team_members mm on mm.channel_id = t.channel_id and mm.member = ${who.key} where t.archived_at is null and (t.title ilike ${like} or t.notes ilike ${like}) order by t.updated_at desc limit 20`;
    return { ok: true, list: await decorate(who, rows as Row[]), files, tasks };
  }
  if (op === "files") { const ch = s(b.ch); await need(ch); return { ok: true, list: await sql`select id, name, mime, size, at, by_member, message_id, task_id from ama_os.team_files where channel_id = ${ch} order by at desc limit 200` }; }
  if (op === "file") {
    const f = (await sql`select * from ama_os.team_files where id = ${s(b.id)}`)[0]; if (!f) return { ok: false, error: "That file has gone." };
    await need(s(f.channel_id)); const d = f.data as Uint8Array;
    let bin = ""; for (let i = 0; i < d.length; i += 0x8000) bin += String.fromCharCode(...d.subarray(i, i + 0x8000));
    return { ok: true, name: f.name, mime: f.mime, data: btoa(bin) };
  }
  if (op === "dm") { staffOnly(); // open (or start) a direct message with these people
    const ks = [...new Set([who.key, ...((b.members ?? []) as string[]).map(s)])].filter((k) => /^(s|g):/.test(k)).sort();
    if (ks.length > 9) return { ok: false, error: "A direct message can have up to 8 other people. Make a private channel instead." };
    const Pm = await P(); if (ks.some((k) => !Pm.get(k)?.active)) return { ok: false, error: "Someone there isn't on the team any more." };
    const dk = ks.join(",");
    let c = (await sql`select id from ama_os.team_channels where dm_key = ${dk}`)[0];
    if (!c) { c = (await sql`insert into ama_os.team_channels (kind, private, dm_key, created_by) values ('dm', true, ${dk}, ${who.key}) on conflict (dm_key) do update set dm_key = excluded.dm_key returning id`)[0];
      for (const k of ks) await sql`insert into ama_os.team_members (channel_id, member) values (${c.id}, ${k}) on conflict do nothing`; }
    return { ok: true, id: c.id };
  }
  if (op === "create") { staffOnly();
    const kind = b.kind === "project" ? "project" : "channel";
    const name = kind === "channel" ? s(b.name).toLowerCase().trim().replace(/[^a-z0-9 _-]/g, "").replace(/\s+/g, "-").slice(0, 60) : s(b.name).trim().slice(0, 80);
    if (!name) return { ok: false, error: "Give it a name." };
    if (kind === "channel" && (await sql`select 1 from ama_os.team_channels where kind = 'channel' and name = ${name} and archived_at is null`).length) return { ok: false, error: "There's already a #" + name + "." };
    const c = (await sql`insert into ama_os.team_channels (kind, name, topic, about, private, due, created_by) values (${kind}, ${name}, ${s(b.topic).slice(0, 200)}, ${s(b.about).slice(0, 2000)}, ${!!b.private}, ${dateOk(b.due)}, ${who.key}) returning id`)[0];
    const add = [...new Set([who.key, ...((b.members ?? []) as string[]).map(s)])];
    for (const k of add) await sql`insert into ama_os.team_members (channel_id, member, role) values (${c.id}, ${k}, ${k === who.key ? "owner" : "member"}) on conflict do nothing`;
    await event(c.id, who, (kind === "project" ? "Project" : "Channel") + " made by " + who.name + ".");
    return { ok: true, id: c.id };
  }
  if (op === "update") { const ch = s(b.ch); await need(ch); if (!(await canManage(who, ch)) && !(await isMember(who, ch))) return { ok: false, error: "Join first." };
    const c = await chanRow(ch); const f = (b.f ?? {}) as Row, ch1: string[] = [];
    if (c.kind === "dm") return { ok: false, error: "Direct messages don't have settings." };
    if ("name" in f) { const n = c.kind === "channel" ? s(f.name).toLowerCase().trim().replace(/[^a-z0-9 _-]/g, "").replace(/\s+/g, "-").slice(0, 60) : s(f.name).trim().slice(0, 80); if (n && n !== c.name) { await sql`update ama_os.team_channels set name = ${n} where id = ${ch}`; ch1.push("renamed it " + (c.kind === "channel" ? "#" : "") + n); } }
    if ("topic" in f && s(f.topic) !== c.topic) { await sql`update ama_os.team_channels set topic = ${s(f.topic).slice(0, 200)} where id = ${ch}`; ch1.push(s(f.topic) ? "set the topic: " + s(f.topic).slice(0, 200) : "cleared the topic"); }
    if ("about" in f) await sql`update ama_os.team_channels set about = ${s(f.about).slice(0, 2000)} where id = ${ch}`;
    if ("due" in f) { await sql`update ama_os.team_channels set due = ${dateOk(f.due)} where id = ${ch}`; if (dateOk(f.due)) ch1.push("set the date to " + dateOk(f.due)); }
    if ("status" in f && ["active", "on hold", "done"].includes(s(f.status))) { await sql`update ama_os.team_channels set status = ${s(f.status)} where id = ${ch}`; ch1.push("marked the project " + s(f.status)); }
    if ("private" in f && await canManage(who, ch)) await sql`update ama_os.team_channels set private = ${!!f.private} where id = ${ch}`;
    if (ch1.length) await event(ch, who, who.name + " " + ch1.join(", ") + ".");
    return { ok: true };
  }
  if (op === "join") { staffOnly(); const ch = s(b.ch), c = await need(ch); if (c.private) return { ok: false, error: "That channel is private. Ask someone in it to add you." };
    await sql`insert into ama_os.team_members (channel_id, member) values (${ch}, ${who.key}) on conflict do nothing`; await event(ch, who, who.name + " joined."); return { ok: true }; }
  if (op === "leave") { const ch = s(b.ch); const c = await chanRow(ch); if (!c) return { ok: true };
    if (c.kind === "dm") { await sql`update ama_os.team_members set muted = true, starred = false where channel_id = ${ch} and member = ${who.key}`; return { ok: true, hidden: true }; }
    await sql`delete from ama_os.team_members where channel_id = ${ch} and member = ${who.key}`; await event(ch, who, who.name + " left."); return { ok: true }; }
  if (op === "add") { const ch = s(b.ch), c = await need(ch); await mine(ch); if (who.guest) return { ok: false, error: "Only AMA staff can add people." };
    if (c.kind === "dm") return { ok: false, error: "Start a new direct message to include more people." };
    const Pm = await P(), names: string[] = [];
    for (const k of ((b.members ?? []) as string[]).map(s)) { const p = Pm.get(k); if (!p?.active) continue;
      const r = await sql`insert into ama_os.team_members (channel_id, member) values (${ch}, ${k}) on conflict do nothing returning 1`; if (r.length) names.push(p.name + (p.guest ? " (guest)" : "")); }
    if (names.length) await event(ch, who, who.name + " added " + names.join(", ") + ".");
    return { ok: true, added: names.length };
  }
  if (op === "remove") { const ch = s(b.ch); await need(ch); const k = s(b.member);
    if (k !== who.key && !(await canManage(who, ch))) return { ok: false, error: "Only the channel's owners (or Mark, Hakan, Sarah) can remove people." };
    const Pm = await P(); const r = await sql`delete from ama_os.team_members where channel_id = ${ch} and member = ${k} returning 1`;
    if (r.length) await event(ch, who, who.name + " removed " + (Pm.get(k)?.name ?? "someone") + ".");
    return { ok: true };
  }
  if (op === "role") { const ch = s(b.ch); if (!(await canManage(who, ch))) return { ok: false, error: "Only owners can change that." };
    await sql`update ama_os.team_members set role = ${b.role === "owner" ? "owner" : "member"} where channel_id = ${ch} and member = ${s(b.member)}`; return { ok: true }; }
  if (op === "archive") { const ch = s(b.ch); if (!(await canManage(who, ch))) return { ok: false, error: "Only the owners (or Mark, Hakan, Sarah) can archive it." };
    if (b.undo) { await sql`update ama_os.team_channels set archived_at = null where id = ${ch}`; await event(ch, who, who.name + " brought it back from the archive."); }
    else { await event(ch, who, who.name + " archived it."); await sql`update ama_os.team_channels set archived_at = now() where id = ${ch}`; }
    return { ok: true }; }
  if (op === "prefs") { const ch = s(b.ch);
    if ("muted" in b) await sql`update ama_os.team_members set muted = ${!!b.muted} where channel_id = ${ch} and member = ${who.key}`;
    if ("starred" in b) await sql`update ama_os.team_members set starred = ${!!b.starred} where channel_id = ${ch} and member = ${who.key}`;
    if ("unread" in b) await sql`update ama_os.team_members set read_at = ${s(b.unread)}::timestamptz - interval '1 millisecond' where channel_id = ${ch} and member = ${who.key}`;
    return { ok: true }; }

  // ---------- projects and tasks
  // 22 Dec 2026 (Tate: "on family profiles we can add a task about them"): tasks about a family live in the shared "Family tasks" project,
  // with the family's key on them, so they show on the family card, in My tasks and in Team.
  if (op === "famtasks" || op === "famtaskadd") {
    const fam = s(b.fam).slice(0, 200); if (!fam) return { ok: false, error: "Which family?" };
    if (op === "famtaskadd") {
      const title = s(b.title).trim().slice(0, 300); if (!title) return { ok: false, error: "What's the task?" };
      let ch = s((await sql`select id from ama_os.team_channels where kind = 'project' and name = 'Family tasks' and archived_at is null order by created_at limit 1`)[0]?.id);
      if (!ch) { ch = s((await sql`insert into ama_os.team_channels (kind, name, topic, about, private, created_by) values ('project', 'Family tasks', 'Tasks about a family', 'Tasks added from a family''s card in AMA OS. Each one links back to the family.', false, ${who.key}) returning id`)[0].id);
        await sql`insert into ama_os.team_members (channel_id, member, role) values (${ch}, ${who.key}, 'owner') on conflict do nothing`; }
      const Pm = await P(), owner = s(b.owner) && Pm.get(s(b.owner)) && !Pm.get(s(b.owner))!.guest ? s(b.owner) : "";
      for (const k of [who.key, owner].filter(Boolean)) await sql`insert into ama_os.team_members (channel_id, member, role) values (${ch}, ${k}, 'member') on conflict do nothing`;
      const mx = (await sql`select coalesce(max(sort), 0) + 1 as m from ama_os.team_tasks where channel_id = ${ch}`)[0].m;
      const r = (await sql`insert into ama_os.team_tasks (channel_id, section, title, notes, owner, status, priority, due, sort, created_by, fam_key, fam_name, dep_on) values (${ch}, ${s(b.famName).slice(0, 80)}, ${title}, ${s(b.notes).slice(0, 8000)},
        ${owner}, 'todo', ${PRI.includes(s(b.priority)) ? s(b.priority) : ""}, ${dateOk(b.due)}, ${Number(mx)}, ${who.key}, ${fam}, ${s(b.famName).slice(0, 200)}, ${!!b.dep && owner.startsWith("s:")}) returning id`)[0];
      await sql`update ama_os.team_channels set last_at = now() where id = ${ch}`;
      if (owner && owner !== who.key) { const { notify } = await import("./push.ts");
        await notify([Pm.get(owner)?.first ?? ""], { title: "New task for you", body: title + (s(b.famName) ? " (" + s(b.famName) + ")" : "") + (dateOk(b.due) ? ", due " + dateOk(b.due) : ""), url: "/#/team?c=" + ch + "&k=" + r.id, tag: "team-task-" + r.id }).catch(() => null); }
    }
    const rows = await sql`select t.id, t.channel_id, t.title, t.notes, t.owner, t.status, t.due, t.created_by, t.created_at, t.done_at, t.done_by, t.dep_on, t.dep_at, t.dep_shift from ama_os.team_tasks t
      where t.fam_key = ${fam} and t.archived_at is null order by (t.status = 'done'), t.due nulls last, t.id desc limit 50`;
    const Pm = await P(), nm = (k: string) => Pm.get(k)?.name ?? "";
    const staff = [...Pm.values()].filter((p) => !p.guest && p.active).map((p) => ({ key: p.key, name: p.name })).sort((a, c) => a.name.localeCompare(c.name));
    return { ok: true, me: who.key, staff, tasks: rows.map((x) => ({ id: Number(x.id), ch: x.channel_id, title: x.title, notes: x.notes, owner: x.owner, ownerName: nm(s(x.owner)), status: x.status, due: x.due ? s(x.due).slice(0, 10) : "",
      by: nm(s(x.created_by)), at: x.created_at, doneAt: x.done_at, dep: { on: !!x.dep_on, at: x.dep_at, shift: s(x.dep_shift) } })) };
  }
  if (op === "famtaskdone") { const id = Number(b.id), t = (await sql`select id, fam_key from ama_os.team_tasks where id = ${id}`)[0]; if (!t || !t.fam_key) return { ok: false, error: "That task has gone." };
    await sql`update ama_os.team_tasks set status = ${b.done ? "done" : "todo"}, done_at = ${b.done ? new Date() : null}, done_by = ${b.done ? who.name : ""} where id = ${id}`; return { ok: true }; }
  if (op === "nextshift") { // 22 Dec 2026 (Tate): a person's next shift from Deputy, shown on a task
    const Pm = await P(), p = Pm.get(s(b.member)); if (!p || p.guest) return { ok: true, shift: null };
    try { const D = await import("./deptask.ts"); const sh = await D.nextShift(p.name); return { ok: true, shift: sh ? sh.text : null, name: p.first }; } catch (e) { return { ok: false, error: "Deputy: " + String(e).slice(0, 120) }; }
  }
  if (op === "tasks") { const ch = s(b.ch); await need(ch); return { ok: true, tasks: await taskList(ch) }; }
  if (op === "mytasks") {
    const rows = await sql`select t.id, t.title, t.status, t.priority, t.due, t.section, t.channel_id, c.name as chan, c.kind from ama_os.team_tasks t join ama_os.team_channels c on c.id = t.channel_id join ama_os.team_members m on m.channel_id = t.channel_id and m.member = ${who.key}
      where t.owner = ${who.key} and t.archived_at is null and c.archived_at is null and (t.status <> 'done' or t.done_at > now() - interval '7 days') order by (t.status = 'done'), t.due nulls last, t.sort`;
    return { ok: true, list: rows.map((r) => ({ ...r, id: Number(r.id), due: r.due ? s(r.due).slice(0, 10) : "" })) };
  }
  if (op === "taskadd") { const ch = s(b.ch); await need(ch); await mine(ch);
    const title = s(b.title).trim().slice(0, 300); if (!title) return { ok: false, error: "What's the task?" };
    const mx = (await sql`select coalesce(max(sort), 0) + 1 as m from ama_os.team_tasks where channel_id = ${ch}`)[0].m;
    const owner = s(b.owner) && (await isMember({ ...who, key: s(b.owner) }, ch)) ? s(b.owner) : "";
    const r = (await sql`insert into ama_os.team_tasks (channel_id, section, title, notes, owner, status, priority, due, sort, created_by) values (${ch}, ${s(b.section).slice(0, 80)}, ${title}, ${s(b.notes).slice(0, 8000)},
      ${owner}, ${STATUS.includes(s(b.status)) ? s(b.status) : "todo"}, ${PRI.includes(s(b.priority)) ? s(b.priority) : ""}, ${dateOk(b.due)}, ${Number(mx)}, ${who.key}) returning id`)[0];
    await sql`update ama_os.team_channels set last_at = now() where id = ${ch}`;
    if (b.dep && owner.startsWith("s:")) await sql`update ama_os.team_tasks set dep_on = true where id = ${r.id}`; // 22 Dec 2026: on their next Deputy shift (deptask.ts)
    if (owner && owner !== who.key && owner.startsWith("s:")) { const Pm = await P(); const c = await chanRow(ch); const { notify } = await import("./push.ts");
      await notify([Pm.get(owner)?.first ?? ""], { title: "New task for you" + (c ? " in " + c.name : ""), body: title + (dateOk(b.due) ? " (due " + dateOk(b.due) + ")" : ""), url: "/#/team?c=" + ch + "&k=" + r.id, tag: "team-task-" + r.id }).catch(() => null); }
    return { ok: true, id: Number(r.id) };
  }
  if (op === "taskupd") {
    const t = (await sql`select * from ama_os.team_tasks where id = ${Number(b.id)}`)[0]; if (!t) return { ok: false, error: "That task has gone." };
    const ch = s(t.channel_id); await need(ch); await mine(ch);
    const f = (b.f ?? {}) as Row, Pm = await P();
    if ("title" in f && s(f.title).trim()) await sql`update ama_os.team_tasks set title = ${s(f.title).trim().slice(0, 300)} where id = ${t.id}`;
    if ("notes" in f) await sql`update ama_os.team_tasks set notes = ${s(f.notes).slice(0, 8000)} where id = ${t.id}`;
    if ("section" in f) await sql`update ama_os.team_tasks set section = ${s(f.section).slice(0, 80)} where id = ${t.id}`;
    if ("priority" in f && PRI.includes(s(f.priority))) await sql`update ama_os.team_tasks set priority = ${s(f.priority)} where id = ${t.id}`;
    if ("due" in f) await sql`update ama_os.team_tasks set due = ${dateOk(f.due)} where id = ${t.id}`;
    if ("dep" in f) await sql`update ama_os.team_tasks set dep_on = ${!!f.dep}, dep_err = '' where id = ${t.id}`; // 22 Dec 2026: on their next Deputy shift
    if ("owner" in f && s(f.owner) !== t.owner && !t.dep_roster) await sql`update ama_os.team_tasks set dep_shift = '', dep_err = '' where id = ${t.id}`;
    if ("sort" in f && isFinite(Number(f.sort))) await sql`update ama_os.team_tasks set sort = ${Number(f.sort)} where id = ${t.id}`;
    if ("owner" in f && s(f.owner) !== t.owner) { const o = s(f.owner);
      if (o && !(await sql`select 1 from ama_os.team_members where channel_id = ${ch} and member = ${o}`).length) return { ok: false, error: "Add them to the project first." };
      await sql`update ama_os.team_tasks set owner = ${o} where id = ${t.id}`;
      if (o && o !== who.key && o.startsWith("s:")) { const c = await chanRow(ch); const { notify } = await import("./push.ts");
        await notify([Pm.get(o)?.first ?? ""], { title: who.name.split(" ")[0] + " gave you a task" + (c ? " in " + c.name : ""), body: s(t.title), url: "/#/team?c=" + ch + "&k=" + t.id, tag: "team-task-" + t.id }).catch(() => null); } }
    if ("status" in f && STATUS.includes(s(f.status)) && s(f.status) !== t.status) {
      const st = s(f.status);
      await sql`update ama_os.team_tasks set status = ${st}, done_at = ${st === "done" ? new Date() : null}, done_by = ${st === "done" ? who.name : ""} where id = ${t.id}`;
      if (st === "done" || st === "blocked") await event(ch, who, who.name + (st === "done" ? " finished " : " marked as stuck: ") + "“" + s(t.title) + "”");
    }
    await sql`update ama_os.team_tasks set updated_at = now() where id = ${t.id}`;
    return { ok: true };
  }
  if (op === "taskarchive") { const t = (await sql`select channel_id from ama_os.team_tasks where id = ${Number(b.id)}`)[0]; if (!t) return { ok: true };
    await need(s(t.channel_id)); await mine(s(t.channel_id));
    await sql`update ama_os.team_tasks set archived_at = ${b.undo ? null : new Date()} where id = ${Number(b.id)}`; return { ok: true }; }
  if (op === "task") { const t = (await sql`select channel_id from ama_os.team_tasks where id = ${Number(b.id)}`)[0]; if (!t) return { ok: false, error: "That task has gone." };
    await need(s(t.channel_id));
    const task = (await taskList(s(t.channel_id))).find((x) => x.id === Number(b.id));
    const comments = await decorate(who, await sql`select * from ama_os.team_messages where task_id = ${Number(b.id)} order by id` as Row[]);
    const files = await sql`select id, name, mime, size, at, by_member from ama_os.team_files where task_id = ${Number(b.id)} order by at`;
    return { ok: true, task, comments, files };
  }
  if (op === "sub") { const t = (await sql`select channel_id from ama_os.team_tasks where id = ${Number(b.task)}`)[0]; if (!t) return { ok: false, error: "That task has gone." };
    await mine(s(t.channel_id));
    if (b.add) { const mx = (await sql`select coalesce(max(sort), 0) + 1 as m from ama_os.team_subtasks where task_id = ${Number(b.task)}`)[0].m; await sql`insert into ama_os.team_subtasks (task_id, title, sort) values (${Number(b.task)}, ${s(b.add).slice(0, 300)}, ${Number(mx)})`; }
    if (b.toggle) await sql`update ama_os.team_subtasks set done = not done where id = ${Number(b.toggle)} and task_id = ${Number(b.task)}`;
    if (b.drop) await sql`delete from ama_os.team_subtasks where id = ${Number(b.drop)} and task_id = ${Number(b.task)}`;
    await sql`update ama_os.team_tasks set updated_at = now() where id = ${Number(b.task)}`;
    return { ok: true };
  }

  // ---------- guests (people who aren't staff), staff managers only
  if (op === "guests") { if (!who.mgmt) return { ok: false, error: "Only Mark, Hakan, Sarah and Tate manage guests." };
    const g = await sql`select g.id, g.name, g.email, g.phone, g.note, g.created_by, g.created_at, g.revoked_at, g.last_seen_at,
        (select array_agg(c.name) from ama_os.team_members m join ama_os.team_channels c on c.id = m.channel_id where m.member = 'g:' || g.id and c.kind <> 'dm') as chans from ama_os.team_guests g order by g.revoked_at nulls first, g.name`;
    return { ok: true, list: g };
  }
  if (op === "guestadd" || op === "guestlink") { if (!who.mgmt) return { ok: false, error: "Only Mark, Hakan, Sarah and Tate manage guests." };
    const raw = crypto.getRandomValues(new Uint8Array(24)), key = btoa(String.fromCharCode(...raw)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const hash = await sha(key);
    let id = s(b.id);
    if (op === "guestadd") { const name = s(b.name).trim().slice(0, 80); if (!name) return { ok: false, error: "Their name, please." };
      id = s((await sql`insert into ama_os.team_guests (name, email, phone, note, token_hash, created_by) values (${name}, ${s(b.email).trim().slice(0, 120)}, ${s(b.phone).trim().slice(0, 30)}, ${s(b.note).slice(0, 200)}, ${hash}, ${who.name}) returning id`)[0].id);
      for (const ch of ((b.chans ?? []) as string[]).map(s)) if (await canManage(who, ch) || await isMember(who, ch)) { await sql`insert into ama_os.team_members (channel_id, member) values (${ch}, ${"g:" + id}) on conflict do nothing`; await event(ch, who, who.name + " added " + name + " (guest)."); }
    } else await sql`update ama_os.team_guests set token_hash = ${hash}, revoked_at = null where id = ${id}`;
    return { ok: true, id, link: "https://ama-os.train-ama.com/team/#" + key };
  }
  if (op === "guestrevoke") { if (!who.mgmt) return { ok: false, error: "Only Mark, Hakan, Sarah and Tate manage guests." };
    await sql`update ama_os.team_guests set revoked_at = now() where id = ${s(b.id)}`; return { ok: true }; }
  return { ok: false, error: "Unknown Team request." };
}

export async function sha(v: string) { const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v))); return [...d].map((x) => x.toString(16).padStart(2, "0")).join(""); }
/** The guest behind a private link (amaos-team). */
export async function guestFor(key: string): Promise<Who | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(key)) return null;
  const g = (await sql`select id, name from ama_os.team_guests where token_hash = ${await sha(key)} and revoked_at is null`)[0]; if (!g) return null;
  await sql`update ama_os.team_guests set last_seen_at = now() where id = ${g.id}`;
  return { key: "g:" + g.id, name: s(g.name), first: firstOf(s(g.name)), guest: true, mgmt: false };
}
export const isTeamMgmt = (first: string, role: string) => MGMT.includes(first.toLowerCase()) || /^(owner|full)$/i.test(role);
export { SL as TASK_LABELS };
