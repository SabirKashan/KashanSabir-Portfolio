-- The data the app starts with, next to the list of places in the migrations. Checked on 24 December 2026.
-- Safe to run again: rows that already exist are left as they are.
-- There are no race results here. Load them on the admin page, from a CSV that the organiser agreed to share.

insert into public.cities (slug, name, name_ur, lat, lng, featured) values
  ('islamabad', 'Islamabad', 'اسلام آباد', 33.6844, 73.0479, true),
  ('rawalpindi', 'Rawalpindi', 'راولپنڈی', 33.5651, 73.0169, true),
  ('lahore', 'Lahore', 'لاہور', 31.5204, 74.3587, true),
  ('karachi', 'Karachi', 'کراچی', 24.8607, 67.0011, true),
  ('nathia-gali', 'Nathia Gali', 'نتھیا گلی', 34.0729, 73.3812, true)
on conflict do nothing;

insert into public.clubs (slug, name, city_id, website, strava_club)
select v.slug, v.name, c.id, v.website, v.strava_club
from (values
  ('islamabad-run-with-us', 'Islamabad Run With Us', 'islamabad', 'https://islamabadrunwithus.com', null),
  ('margalla-trail-runners', 'Margalla Trail Runners', 'islamabad', 'https://margallatrailrunners.com', null),
  ('islamabad-running-club', 'Islamabad Running Club', 'islamabad', 'https://www.islamabadrunningclub.pk', null),
  ('falcon-triathlon-club', 'Falcon Triathlon Club', 'lahore', 'https://falcontriathlonclub.com', null),
  ('run-karachi-run', 'Run Karachi Run', 'karachi', null, 'https://www.strava.com/clubs/run-karachi-run-228384')
) as v (slug, name, city_slug, website, strava_club)
join public.cities c on c.slug = v.city_slug
on conflict do nothing;

-- The organiser has only given the month for Galiyat Mountain Trail, so its date is not confirmed.
insert into public.races
  (slug, name, organiser, city_id, race_date, date_confirmed, venue, signup_url, source_url, last_checked_at)
select v.slug, v.name, v.organiser, c.id, v.race_date::date, v.date_confirmed, v.venue, v.url, v.url,
  '2026-12-24 12:00+05'::timestamptz
from (values
  ('byd-karachi-marathon-2027', 'BYD Karachi Marathon 2027', 'Sports in Pakistan', 'karachi',
    '2027-01-03', true, 'Nishan-e-Pakistan, Sea View', 'https://intralaps.com/km/karachimarathon'),
  ('islamabad-marathon-2027', 'Islamabad Marathon 2027', 'Islamabad Run With Us', 'islamabad',
    '2027-01-17', true, null, 'https://islamabadrunwithus.com/event/view/islamabad-marathon-2027'),
  ('lahore-marathon-2027', 'Lahore Marathon 2027', 'Falcon Triathlon Club', 'lahore',
    '2027-01-31', true, null, 'https://bookme.pk/events/lahore-marathon-2027'),
  ('margalla-trail-running-festival-2027', 'Margalla Trail Running Festival 2027', 'Margalla Trail Runners', 'islamabad',
    '2027-02-07', true, 'Trail 4 Parking, Pir Sohawa Road', 'https://margallatrailrunners.com/paid-events/'),
  ('margalla-hills-marathon-2027', 'Margalla Hills Marathon 2027', 'Islamabad Run With Us', 'islamabad',
    '2027-03-28', true, 'Trail 2, Japanese Zoo Parking', 'https://islamabadrunwithus.com/event/view/margalla-hills-marathon-2027'),
  ('margalla-marathon-2027', 'Margalla Marathon 2027', 'Margalla Trail Runners', 'islamabad',
    '2027-04-04', true, 'Chand Tara, Pak China Friendship Centre', 'https://margallatrailrunners.com/margalla-marathon/'),
  ('margalla-triathlon-and-5k-2027', 'Margalla Triathlon and 5K 2027', 'Margalla Trail Runners', 'islamabad',
    '2027-04-18', true, 'Gulberg Greens', 'https://margallatrailrunners.com/margallatriathlon/'),
  ('galiyat-mountain-trail-2027', 'Galiyat Mountain Trail 2027', 'Margalla Trail Runners', 'nathia-gali',
    '2027-07-01', false, 'Nathia Gali', 'https://margallatrailrunners.com/galiyatmountaintrail/'),
  ('margalla-backyard-ultra-2027', 'Margalla Backyard Ultra 2027', 'Margalla Trail Runners', 'islamabad',
    '2027-12-04', true, 'Fatima Jinnah Park (F-9)', 'https://margallatrailrunners.com/margallabackyardultra/')
) as v (slug, name, organiser, city_slug, race_date, date_confirmed, venue, url)
join public.cities c on c.slug = v.city_slug
on conflict do nothing;

-- Fees in PKR. Two equal fees: a fixed price. Only the first: "from". None: not announced.
insert into public.race_distances (race_id, label, km, fee_min_pkr, fee_max_pkr, note, is_kids)
select r.id, v.label, v.km, v.fee_min, v.fee_max, v.note, v.is_kids
from (values
  ('byd-karachi-marathon-2027', '5K', 5, 4000, 4000, null, false),
  ('byd-karachi-marathon-2027', 'Half marathon', 21.0975, 6000, 6000, null, false),
  ('byd-karachi-marathon-2027', 'Full marathon', 42.195, 7000, 7000, null, false),
  ('byd-karachi-marathon-2027', 'Relay, team of 4', null, 16000, 16000, null, false),

  ('islamabad-marathon-2027', 'Kids race', null, 2000, 2000, null, true),
  ('islamabad-marathon-2027', '5K', 5, 4000, 5000, 'PKR 5,000 from 15 January', false),
  ('islamabad-marathon-2027', '10K', 10, 4000, 5000, 'PKR 5,000 from 15 January', false),
  ('islamabad-marathon-2027', 'Half marathon', 21.0975, 4000, 5000, 'PKR 5,000 from 15 January', false),
  ('islamabad-marathon-2027', 'Full marathon', 42.195, 4000, 5000, 'PKR 5,000 from 15 January', false),

  ('lahore-marathon-2027', '5K', 5, 2500, null, null, false),
  ('lahore-marathon-2027', 'Half marathon', 21.0975, 2500, null, null, false),
  ('lahore-marathon-2027', 'Full marathon', 42.195, 2500, null, null, false),

  ('margalla-trail-running-festival-2027', 'Kids race', null, 2000, 2000, null, true),
  ('margalla-trail-running-festival-2027', '5K', 5, 3000, 4000, null, false),
  ('margalla-trail-running-festival-2027', '10K', 10, 3000, 4000, null, false),
  ('margalla-trail-running-festival-2027', '14K', 14, 3000, 4000, null, false),
  ('margalla-trail-running-festival-2027', '21K', 21, 3000, 4000, null, false),
  ('margalla-trail-running-festival-2027', '42K', 42, 3000, 4000, null, false),

  ('margalla-hills-marathon-2027', 'Trail 5K', 5, 3000, 3000, null, false),
  ('margalla-hills-marathon-2027', 'Half marathon', 21.0975, 3500, 3500, null, false),
  ('margalla-hills-marathon-2027', 'Full marathon', 42.195, 4500, 4500, null, false),

  ('margalla-marathon-2027', 'Half marathon', 21.0975, 4000, null, 'Confirm the distance with the organiser', false),
  ('margalla-marathon-2027', 'Full marathon', 42.195, 4000, null, 'Confirm the distance with the organiser', false),

  ('margalla-triathlon-and-5k-2027', '5K', 5, 3000, 3000, null, false),
  ('margalla-triathlon-and-5k-2027', 'Triathlon', null, 12000, null, null, false),

  ('galiyat-mountain-trail-2027', '20K', 20, null, null, null, false),
  ('galiyat-mountain-trail-2027', '30K', 30, null, null, null, false),
  ('galiyat-mountain-trail-2027', '50K', 50, null, null, null, false),
  ('galiyat-mountain-trail-2027', '80K', 80, null, null, null, false),
  ('galiyat-mountain-trail-2027', '100K', 100, null, null, null, false),

  ('margalla-backyard-ultra-2027', 'Last runner standing', null, null, null, null, false)
) as v (race_slug, label, km, fee_min, fee_max, note, is_kids)
join public.races r on r.slug = v.race_slug
on conflict do nothing;

-- Weekly runs, all free. Level and pace stay empty until a club gives them. 1 is Monday, 7 is Sunday.
insert into public.weekly_runs
  (club_id, title, weekday, start_time, time_is_approximate, area, meeting_point, run_type, distance_km)
select c.id, v.title, v.weekday, v.start_time::time, v.approximate, v.area, v.meeting_point, v.run_type, v.distance_km
from (values
  ('islamabad-run-with-us', 'Monday Intervals', 1, '17:30', false, 'Sports Complex', 'Outer Track, Sports Complex', 'track', null),
  ('islamabad-run-with-us', 'Tuesday Run', 2, '18:20', false, 'E-7', 'Pak Farid Park, E-7', 'road', null),
  ('islamabad-run-with-us', 'Thursday Ritual Hike', 4, '15:00', true, 'Pir Sohawa Road', 'Trail 4 Parking', 'hike', null),
  ('islamabad-run-with-us', 'Friday Night Run', 5, '19:30', false, 'F-6/3', 'Shalimar Cricket Ground, F-6/3', 'road', null),
  ('islamabad-run-with-us', 'Sunday Community Hike/Run', 7, '07:00', true, 'F-6/3', 'Shalimar Cricket Ground, F-6/3', 'mixed', null),
  ('margalla-trail-runners', 'Track Intervals', 2, '17:30', false, 'Sports Complex', 'Outer Track, Sports Complex', 'track', null),
  ('margalla-trail-runners', 'Trail 3 and 5 Run', 3, '17:30', false, 'Margalla Road', 'Trail 3 Parking, Margalla Road', 'trail', 8),
  ('margalla-trail-runners', 'Tempo Run', 4, '17:30', false, 'Sports Complex', 'Outer Track, Sports Complex', 'track', null),
  ('margalla-trail-runners', 'Sunday Long Trail Run', 7, '05:30', false, 'Pir Sohawa Road', 'Trail 4 Parking, Pir Sohawa Road', 'trail', null)
) as v (club_slug, title, weekday, start_time, approximate, area, meeting_point, run_type, distance_km)
join public.clubs c on c.slug = v.club_slug
on conflict do nothing;
