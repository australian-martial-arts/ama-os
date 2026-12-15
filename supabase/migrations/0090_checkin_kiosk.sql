-- 15 Dec 2026 (Tate: "read the ama toolkit for the tablet code and how we can control it via free kiosk and set it up for the new
-- check in system"). The Toolkit's TV page stays FreeKiosk's screensaver and decides FreeKiosk's main page (one owner); AMA OS only
-- reads FreeKiosk on the tablet (battery, device name) and sends its own page small commands (reload, show its name).
-- checkin_devices.kiosk: what the tablet last reported {battery, charging, device, fk, app, at}
-- checkin_devices.cmd:   one waiting command {id, do, by, at}; the tablet clears it when done
-- checkin_settings.kiosk: on the '*' row, the FreeKiosk REST API port and key the tablets use (the same as in the Toolkit's TV Settings)
alter table ama_os.checkin_devices add column if not exists kiosk jsonb;
alter table ama_os.checkin_devices add column if not exists cmd jsonb;
alter table ama_os.checkin_settings add column if not exists kiosk jsonb;
