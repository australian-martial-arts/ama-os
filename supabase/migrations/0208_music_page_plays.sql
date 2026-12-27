-- 27 Dec 2026 (Tate: "add reporting like u do for little dragon classes, unfortunately music is run on ios devices"): the music page (/music/) logs what it plays too.
-- page: which page played it (double = Little Dragons double class, music = the music page, for the outside classes).
-- uid: the phone's own id for each stretch: phones log offline and send later, so a stretch sent twice is kept once.
alter table ama_os.music_plays add column if not exists page text not null default 'double';
alter table ama_os.music_plays add column if not exists uid text;
create unique index if not exists music_plays_uid on ama_os.music_plays (device_id, uid);
