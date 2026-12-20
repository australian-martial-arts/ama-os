-- 19 Dec 2026 (Tate: "in this class today out of the 30 min only 20 min of music was played"): the class's end time too, so the report shows minutes of music out of the class's length.
alter table ama_os.music_plays add column if not exists class_end text not null default '';
