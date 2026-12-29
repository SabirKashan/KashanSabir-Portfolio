
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "attendances": {
                  Row: {
                    "created_at": string,"session_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"session_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"session_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendances_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "run_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendances_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"challenge_logos": {
                  Row: {
                    "challenge_id": string,"image": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"image": string
                  }
                  Update: {
                    "challenge_id"?: string,"image"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_logos_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: true
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_members": {
                  Row: {
                    "challenge_id": string,"created_at": string,"ticket": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"created_at"?: string,"ticket"?: string,"user_id": string
                  }
                  Update: {
                    "challenge_id"?: string,"created_at"?: string,"ticket"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_members_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"challenge_reports": {
                  Row: {
                    "challenge_id": string,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"token"?: string
                  }
                  Update: {
                    "challenge_id"?: string,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_reports_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: true
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_runs": {
                  Row: {
                    "challenge_id": string,"created_at": string,"id": string,"km": number,"reasons": (string)[],"run_day": string,"seconds": number,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"created_at"?: string,"id"?: string,"km": number,"reasons"?: (string)[],"run_day": string,"seconds": number,"status"?: string,"user_id": string
                  }
                  Update: {
                    "challenge_id"?: string,"created_at"?: string,"id"?: string,"km"?: number,"reasons"?: (string)[],"run_day"?: string,"seconds"?: number,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_runs_challenge_id_user_id_fkey"
      columns: ["challenge_id","user_id"]
isOneToOne: false
      referencedRelation: "challenge_members"
      referencedColumns: ["challenge_id","user_id"]
    }
                  ]
                },"challenge_screenshots": {
                  Row: {
                    "image": string,"run_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "image": string,"run_id": string
                  }
                  Update: {
                    "image"?: string,"run_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_screenshots_run_id_fkey"
      columns: ["run_id"]
isOneToOne: true
      referencedRelation: "challenge_runs"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_tickets": {
                  Row: {
                    "challenge_id": string,"ticket": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"ticket": string
                  }
                  Update: {
                    "challenge_id"?: string,"ticket"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_tickets_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_winners": {
                  Row: {
                    "challenge_id": string,"place": number,"ticket": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"place": number,"ticket": string,"user_id"?: string | null
                  }
                  Update: {
                    "challenge_id"?: string,"place"?: number,"ticket"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_winners_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_winners_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"challenges": {
                  Row: {
                    "brand": string,"city_id": string | null,"colour": string,"created_at": string,"drawn_at": string | null,"ends_on": string,"goal_type": string,"goal_value": number,"id": string,"name": string,"prize_count": number,"prizes": string | null,"published": boolean,"rules": string | null,"seed": string | null,"seed_hash": string | null,"slug": string,"starts_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand": string,"city_id"?: string | null,"colour"?: string,"created_at"?: string,"drawn_at"?: string | null,"ends_on": string,"goal_type": string,"goal_value": number,"id"?: string,"name": string,"prize_count"?: number,"prizes"?: string | null,"published"?: boolean,"rules"?: string | null,"seed"?: string | null,"seed_hash"?: string | null,"slug": string,"starts_on": string
                  }
                  Update: {
                    "brand"?: string,"city_id"?: string | null,"colour"?: string,"created_at"?: string,"drawn_at"?: string | null,"ends_on"?: string,"goal_type"?: string,"goal_value"?: number,"id"?: string,"name"?: string,"prize_count"?: number,"prizes"?: string | null,"published"?: boolean,"rules"?: string | null,"seed"?: string | null,"seed_hash"?: string | null,"slug"?: string,"starts_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenges_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"cities": {
                  Row: {
                    "featured": boolean,"id": string,"lat": number,"lng": number,"name": string,"name_ur": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "featured"?: boolean,"id"?: string,"lat": number,"lng": number,"name": string,"name_ur": string,"slug": string
                  }
                  Update: {
                    "featured"?: boolean,"id"?: string,"lat"?: number,"lng"?: number,"name"?: string,"name_ur"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"club_claims": {
                  Row: {
                    "club_id": string,"created_at": string,"id": string,"message": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": string,"created_at"?: string,"id"?: string,"message": string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "club_id"?: string,"created_at"?: string,"id"?: string,"message"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_claims_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_claims_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"club_leaders": {
                  Row: {
                    "club_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": string,"user_id": string
                  }
                  Update: {
                    "club_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_leaders_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_leaders_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"club_members": {
                  Row: {
                    "club_id": string,"created_at": string,"level": string | null,"message": string | null,"show_city": boolean,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "club_id": string,"created_at"?: string,"level"?: string | null,"message"?: string | null,"show_city"?: boolean,"status"?: string,"user_id": string
                  }
                  Update: {
                    "club_id"?: string,"created_at"?: string,"level"?: string | null,"message"?: string | null,"show_city"?: boolean,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "club_members_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "club_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"clubs": {
                  Row: {
                    "about": string | null,"city_id": string,"created_at": string,"id": string,"instagram": string | null,"name": string,"slug": string,"status": string,"strava_club": string | null,"verified": boolean,"village": string | null,"website": string | null,"women_only": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: string | null,"city_id": string,"created_at"?: string,"id"?: string,"instagram"?: string | null,"name": string,"slug": string,"status"?: string,"strava_club"?: string | null,"verified"?: boolean,"village"?: string | null,"website"?: string | null,"women_only"?: boolean
                  }
                  Update: {
                    "about"?: string | null,"city_id"?: string,"created_at"?: string,"id"?: string,"instagram"?: string | null,"name"?: string,"slug"?: string,"status"?: string,"strava_club"?: string | null,"verified"?: boolean,"village"?: string | null,"website"?: string | null,"women_only"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "clubs_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"hide_requests": {
                  Row: {
                    "contact_email": string | null,"created_at": string,"id": string,"reason": string | null,"result_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_email"?: string | null,"created_at"?: string,"id"?: string,"reason"?: string | null,"result_id": string,"status"?: string
                  }
                  Update: {
                    "contact_email"?: string | null,"created_at"?: string,"id"?: string,"reason"?: string | null,"result_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hide_requests_result_id_fkey"
      columns: ["result_id"]
isOneToOne: false
      referencedRelation: "results"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "city_id": string | null,"club_id": string | null,"created_at": string,"display_name": string | null,"handle": string,"is_adult": boolean | null,"is_public": boolean,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city_id"?: string | null,"club_id"?: string | null,"created_at"?: string,"display_name"?: string | null,"handle": string,"is_adult"?: boolean | null,"is_public"?: boolean,"role"?: string,"user_id": string
                  }
                  Update: {
                    "city_id"?: string | null,"club_id"?: string | null,"created_at"?: string,"display_name"?: string | null,"handle"?: string,"is_adult"?: boolean | null,"is_public"?: boolean,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    }
                  ]
                },"race_distances": {
                  Row: {
                    "fee_max_pkr": number | null,"fee_min_pkr": number | null,"id": string,"is_kids": boolean,"km": number | null,"label": string,"note": string | null,"race_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fee_max_pkr"?: number | null,"fee_min_pkr"?: number | null,"id"?: string,"is_kids"?: boolean,"km"?: number | null,"label": string,"note"?: string | null,"race_id": string
                  }
                  Update: {
                    "fee_max_pkr"?: number | null,"fee_min_pkr"?: number | null,"id"?: string,"is_kids"?: boolean,"km"?: number | null,"label"?: string,"note"?: string | null,"race_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "race_distances_race_id_fkey"
      columns: ["race_id"]
isOneToOne: false
      referencedRelation: "races"
      referencedColumns: ["id"]
    }
                  ]
                },"race_reviews": {
                  Row: {
                    "body": string | null,"course": number,"created_at": string,"id": string,"medal": number,"race_id": string,"status": string,"timing": number,"user_id": string,"value": number,"water": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"course": number,"created_at"?: string,"id"?: string,"medal": number,"race_id": string,"status"?: string,"timing": number,"user_id": string,"value": number,"water": number
                  }
                  Update: {
                    "body"?: string | null,"course"?: number,"created_at"?: string,"id"?: string,"medal"?: number,"race_id"?: string,"status"?: string,"timing"?: number,"user_id"?: string,"value"?: number,"water"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "race_reviews_race_id_fkey"
      columns: ["race_id"]
isOneToOne: false
      referencedRelation: "races"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "race_reviews_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"race_suggestions": {
                  Row: {
                    "about": string | null,"city_id": string,"created_at": string,"id": string,"link": string | null,"name": string,"race_date": string | null,"status": string,"user_id": string,"village": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: string | null,"city_id": string,"created_at"?: string,"id"?: string,"link"?: string | null,"name": string,"race_date"?: string | null,"status"?: string,"user_id": string,"village"?: string | null
                  }
                  Update: {
                    "about"?: string | null,"city_id"?: string,"created_at"?: string,"id"?: string,"link"?: string | null,"name"?: string,"race_date"?: string | null,"status"?: string,"user_id"?: string,"village"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "race_suggestions_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "race_suggestions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"races": {
                  Row: {
                    "city_id": string,"created_at": string,"date_confirmed": boolean,"id": string,"last_checked_at": string,"name": string,"organiser": string,"race_date": string,"signup_url": string | null,"slug": string,"source_url": string | null,"venue": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "city_id": string,"created_at"?: string,"date_confirmed"?: boolean,"id"?: string,"last_checked_at"?: string,"name": string,"organiser": string,"race_date": string,"signup_url"?: string | null,"slug": string,"source_url"?: string | null,"venue"?: string | null
                  }
                  Update: {
                    "city_id"?: string,"created_at"?: string,"date_confirmed"?: boolean,"id"?: string,"last_checked_at"?: string,"name"?: string,"organiser"?: string,"race_date"?: string,"signup_url"?: string | null,"slug"?: string,"source_url"?: string | null,"venue"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "races_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"result_claims": {
                  Row: {
                    "created_at": string,"id": string,"result_id": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"result_id": string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"result_id"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "result_claims_result_id_fkey"
      columns: ["result_id"]
isOneToOne: false
      referencedRelation: "results"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "result_claims_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"results": {
                  Row: {
                    "bib": string,"chip_seconds": number | null,"created_at": string,"gender": string | null,"gender_rank": number | null,"gun_seconds": number | null,"hidden": boolean,"id": string,"name": string,"overall_rank": number | null,"race_distance_id": string,"race_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bib": string,"chip_seconds"?: number | null,"created_at"?: string,"gender"?: string | null,"gender_rank"?: number | null,"gun_seconds"?: number | null,"hidden"?: boolean,"id"?: string,"name": string,"overall_rank"?: number | null,"race_distance_id": string,"race_id": string
                  }
                  Update: {
                    "bib"?: string,"chip_seconds"?: number | null,"created_at"?: string,"gender"?: string | null,"gender_rank"?: number | null,"gun_seconds"?: number | null,"hidden"?: boolean,"id"?: string,"name"?: string,"overall_rank"?: number | null,"race_distance_id"?: string,"race_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "results_race_distance_id_race_id_fkey"
      columns: ["race_distance_id","race_id"]
isOneToOne: false
      referencedRelation: "race_distances"
      referencedColumns: ["id","race_id"]
    },{
      foreignKeyName: "results_race_id_fkey"
      columns: ["race_id"]
isOneToOne: false
      referencedRelation: "races"
      referencedColumns: ["id"]
    }
                  ]
                },"rsvps": {
                  Row: {
                    "created_at": string,"session_id": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"session_id": string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"session_id"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rsvps_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "run_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rsvps_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"run_sessions": {
                  Row: {
                    "area": string | null,"edited": boolean,"id": string,"map_url": string | null,"meeting_point": string | null,"note": string | null,"starts_at": string,"status": string,"week_start": string,"weekly_run_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "area"?: string | null,"edited"?: boolean,"id"?: string,"map_url"?: string | null,"meeting_point"?: string | null,"note"?: string | null,"starts_at": string,"status"?: string,"week_start": string,"weekly_run_id": string
                  }
                  Update: {
                    "area"?: string | null,"edited"?: boolean,"id"?: string,"map_url"?: string | null,"meeting_point"?: string | null,"note"?: string | null,"starts_at"?: string,"status"?: string,"week_start"?: string,"weekly_run_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "run_sessions_weekly_run_id_fkey"
      columns: ["weekly_run_id"]
isOneToOne: false
      referencedRelation: "weekly_runs"
      referencedColumns: ["id"]
    }
                  ]
                },"season_races": {
                  Row: {
                    "race_id": string,"season_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "race_id": string,"season_id": string
                  }
                  Update: {
                    "race_id"?: string,"season_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "season_races_race_id_fkey"
      columns: ["race_id"]
isOneToOne: false
      referencedRelation: "races"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "season_races_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"seasons": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"open": boolean,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"open"?: boolean,"slug": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"open"?: boolean,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"team_members": {
                  Row: {
                    "created_at": string,"season_id": string,"team_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"season_id": string,"team_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"season_id"?: string,"team_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_team_id_season_id_fkey"
      columns: ["team_id","season_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id","season_id"]
    },{
      foreignKeyName: "team_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"teams": {
                  Row: {
                    "company": string,"created_at": string,"id": string,"name": string,"season_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company": string,"created_at"?: string,"id"?: string,"name": string,"season_id": string,"status"?: string
                  }
                  Update: {
                    "company"?: string,"created_at"?: string,"id"?: string,"name"?: string,"season_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "teams_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"weekly_runs": {
                  Row: {
                    "active": boolean,"area": string,"club_id": string,"created_at": string,"distance_km": number | null,"id": string,"level": string | null,"map_url": string | null,"meeting_point": string,"pace_max": number | null,"pace_min": number | null,"run_type": string,"start_time": string,"time_is_approximate": boolean,"title": string,"weekday": number,"women_only": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"area": string,"club_id": string,"created_at"?: string,"distance_km"?: number | null,"id"?: string,"level"?: string | null,"map_url"?: string | null,"meeting_point": string,"pace_max"?: number | null,"pace_min"?: number | null,"run_type": string,"start_time": string,"time_is_approximate"?: boolean,"title": string,"weekday": number,"women_only"?: boolean
                  }
                  Update: {
                    "active"?: boolean,"area"?: string,"club_id"?: string,"created_at"?: string,"distance_km"?: number | null,"id"?: string,"level"?: string | null,"map_url"?: string | null,"meeting_point"?: string,"pace_max"?: number | null,"pace_min"?: number | null,"run_type"?: string,"start_time"?: string,"time_is_approximate"?: boolean,"title"?: string,"weekday"?: number,"women_only"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "weekly_runs_club_id_fkey"
      columns: ["club_id"]
isOneToOne: false
      referencedRelation: "clubs"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "can_review_race":
{ Args: { "p_race_id": string }; Returns: boolean
                           },
"check_in":
{ Args: { "p_code": string,"p_session_id": string }; Returns: undefined
                           },
"club_has_leader":
{ Args: { "p_club_slug": string }; Returns: boolean
                           },
"count_challenge_members":
{ Args: { "p_challenge_id": string }; Returns: number
                           },
"count_club_members":
{ Args: { "p_club_id": string }; Returns: number
                           },
"create_team":
{ Args: { "p_company": string,"p_name": string,"p_season_id": string }; Returns: string
                           },
"decide_challenge_run":
{ Args: { "p_approve": boolean,"p_run_id": string }; Returns: undefined
                           },
"decide_review":
{ Args: { "p_approve": boolean,"p_review_id": string }; Returns: undefined
                           },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"get_attendance_code":
{ Args: { "p_session_id": string }; Returns: string
                           },
"get_challenge_report":
{ Args: { "p_token": string }; Returns: {
              "brand": string,"ends_on": string,"finishers": number,"name": string,"people_active": number,"people_joined": number,"starts_on": string,"total_km": number
            }[]
                           },
"get_my_challenge_score":
{ Args: { "p_challenge_id": string }; Returns: {
              "reached": boolean,"score": number,"ticket": string
            }[]
                           },
"get_my_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_profile":
{ Args: { "p_handle": string }; Returns: {
              "city_slug": string,"club_name": string,"club_slug": string,"display_name": string,"handle": string,"is_me": boolean,"is_public": boolean
            }[]
                           },
"get_race_review_summary":
{ Args: { "p_race_id": string }; Returns: {
              "course": number,"medal": number,"review_count": number,"timing": number,"value": number,"water": number
            }[]
                           },
"get_result":
{ Args: { "p_id": string }; Returns: Database["public"]['CompositeTypes']["result_card"][]
                          SetofOptions: {
        from: "*"
        to: "result_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_run":
{ Args: { "p_id": string }; Returns: Database["public"]['CompositeTypes']["run_card"][]
                          SetofOptions: {
        from: "*"
        to: "run_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"get_team_invite":
{ Args: { "p_code": string }; Returns: {
              "company": string,"name": string,"people": number,"season_name": string,"season_slug": string
            }[]
                           },
"join_team":
{ Args: { "p_code": string }; Returns: undefined
                           },
"list_attendance":
{ Args: { "p_session_id": string }; Returns: {
              "created_at": string,"display_name": string
            }[]
                           },
"list_club_members":
{ Args: { "p_club_id": string }; Returns: {
              "came_count": number,"city_slug": string,"created_at": string,"display_name": string,"handle": string,"is_leader": boolean,"is_me": boolean,"level": string,"message": string,"status": string,"user_id": string
            }[]
                           },
"list_leaderboard":
{ Args: { "p_challenge_id": string }; Returns: {
              "display_name": string,"handle": string,"is_me": boolean,"place": number,"reached": boolean,"score": number
            }[]
                           },
"list_league":
{ Args: { "p_season_id": string }; Returns: {
              "company": string,"finishes": number,"name": string,"people": number,"place": number,"points": number
            }[]
                           },
"list_loaded_results":
{ Args: Record<PropertyKey, never>; Returns: {
              "finishers": number,"race_distance_id": string,"race_id": string
            }[]
                           },
"list_my_runs":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['CompositeTypes']["run_card"][]
                          SetofOptions: {
        from: "*"
        to: "run_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"list_my_team":
{ Args: { "p_season_id": string }; Returns: {
              "code": string,"company": string,"is_me": boolean,"member_name": string,"name": string,"status": string
            }[]
                           },
"list_people_coming":
{ Args: { "p_run_id": string }; Returns: {
              "display_name": string,"handle": string,"is_me": boolean
            }[]
                           },
"list_profile_results":
{ Args: { "p_handle": string }; Returns: Database["public"]['CompositeTypes']["result_card"][]
                          SetofOptions: {
        from: "*"
        to: "result_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"list_race_results":
{ Args: { "p_distance_id": string,"p_limit"?: number,"p_offset"?: number,"p_race_id": string }; Returns: Database["public"]['CompositeTypes']["result_card"][]
                          SetofOptions: {
        from: "*"
        to: "result_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"list_race_reviews":
{ Args: { "p_race_id": string }; Returns: {
              "body": string,"course": number,"created_at": string,"id": string,"medal": number,"reviewer_handle": string,"reviewer_name": string,"timing": number,"value": number,"water": number
            }[]
                           },
"list_run_requests":
{ Args: { "p_run_id": string }; Returns: {
              "display_name": string,"handle": string,"status": string,"user_id": string
            }[]
                           },
"list_runs":
{ Args: { "p_club_slug"?: string,"p_from": string,"p_to": string }; Returns: Database["public"]['CompositeTypes']["run_card"][]
                          SetofOptions: {
        from: "*"
        to: "run_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"log_challenge_run":
{ Args: { "p_challenge_id": string,"p_day": string,"p_image": string,"p_km": number,"p_proof"?: string,"p_seconds": number }; Returns: string
                           },
"register_club":
{ Args: { "p_club": Json }; Returns: string
                           },
"run_lucky_draw":
{ Args: { "p_challenge_id": string }; Returns: number
                           },
"save_my_club":
{ Args: { "p_club": Json,"p_club_id": string }; Returns: undefined
                           },
"save_race":
{ Args: { "p_distances": Json,"p_race": Json,"p_race_id": string }; Returns: string
                           },
"search_results":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query": string }; Returns: Database["public"]['CompositeTypes']["result_card"][]
                          SetofOptions: {
        from: "*"
        to: "result_card"
        isOneToOne: false
        isSetofReturn: true
      } },
"set_club_leader":
{ Args: { "p_club_id": string,"p_is_leader": boolean,"p_user_id": string }; Returns: undefined
                           },
"start_reading":
{ Args: { "p_challenge_id": string }; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            "result_card": {
                        "id": string | null,"bib": string | null,"name": string | null,"gender": string | null,"chip_seconds": number | null,"gun_seconds": number | null,"overall_rank": number | null,"gender_rank": number | null,"distance_label": string | null,"distance_km": number | null,"race_slug": string | null,"race_name": string | null,"race_date": string | null,"claim_status": string | null,"runner_handle": string | null
                      },"run_card": {
                        "id": string | null,"weekly_run_id": string | null,"title": string | null,"club_slug": string | null,"club_name": string | null,"city_slug": string | null,"weekday": number | null,"starts_at": string | null,"time_is_approximate": boolean | null,"status": string | null,"edited": boolean | null,"note": string | null,"area": string | null,"meeting_point": string | null,"map_url": string | null,"place_hidden": boolean | null,"distance_km": number | null,"pace_min": number | null,"pace_max": number | null,"level": string | null,"run_type": string | null,"women_only": boolean | null,"coming_count": number | null,"my_status": string | null,"can_manage": boolean | null
                      }
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
