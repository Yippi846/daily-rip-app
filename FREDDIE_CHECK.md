# Freddie D1 check 3
## d1 list
[
  {
    "uuid": "e6ee4a1d-10ba-4e18-b599-5651d351b0ed",
    "name": "daily-rip-online",
    "created_at": "2026-12-24T10:40:57.875Z",
    "version": "production",
    "jurisdiction": null,
    "num_tables": 0,
    "file_size": 200704
  }
]
## counts on daily-rip-online
[
  {
    "results": [
      {
        "usernames": 0,
        "credentials": 0,
        "progress": 0,
        "sessions": 0,
        "attempts": 7
      }
    ],
    "success": true,
    "meta": {
      "served_by": "v3-prod",
      "served_by_region": "WNAM",
      "served_by_colo": "SJC",
      "served_by_primary": true,
      "timings": {
        "sql_duration_ms": 0.2272
      },
      "duration": 0.2272,
      "changes": 0,
      "last_row_id": 0,
      "changed_db": false,
      "size_after": 200704,
      "rows_read": 7,
      "rows_written": 0,
      "total_attempts": 1
    }
  }
]
## worker bindings

 ⛅️ wrangler 4.177.0
────────────────────
✨ Read 2360 files from the assets directory /home/runner/work/daily-rip-app/daily-rip-app/app
Total Upload: 329.67 KiB / gzip: 57.43 KiB
Your Worker has access to the following bindings:
Binding                            Resource         
env.DB (daily-rip-online)          D1 Database      
env.ASSETS                         Assets           

--dry-run: exiting now.
FREDDIE_CHECK_DONE
