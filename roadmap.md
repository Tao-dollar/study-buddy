# Study Bud roadmap

- [x] 1. Folder structure + data model (database tables, privacy rules)
- [x] 2. Design system (calm sage palette) + landing page
- [x] 3. Sign up / login (Google only, per user choice) + onboarding
- [x] 4. Dashboard (greeting, today's classes, deadlines, streak, tip of the day)
- [x] 5. Timetable (week/day view, drag-and-drop, clashes, free slots)
- [x] 6. Reminders (priorities, overdue, done list, snooze)
- [x] 7. Reading planner (goals, auto-scheduling, progress rings)
- [x] 8. Notifications (in-app center + browser notifications)
- [x] 9. Settings (profile, preferences, theme, delete account)
- [x] 10. Installable app (manifest, icons, install button, static offline support)
- [x] 11. Setup/deploy guide + future improvements

All planned app sections are complete. The installable app provides a cached offline fallback; private student data and edits stay online and are not cached or synced offline.

## Planned folder structure
```text
src/
  routes/
    index.tsx              landing
    auth.tsx               sign up / login
    _authenticated/
      route.tsx            sign-in gate
      onboarding.tsx
      dashboard.tsx
      timetable.tsx
      reminders.tsx
      reading.tsx
      notifications.tsx
      settings.tsx
  components/{ui,dashboard,timetable,reminders,reading,layout}/
  lib/{greeting,clash,free-slots,schedule-reading,microcopy,tips}.ts
  hooks/{use-profile,use-notifications,use-install-prompt}.ts
public/manifest.webmanifest, icons/
```

## Data model
- profiles: name, university, course, level, study times, reminder time, notification + timetable prefs, theme
- courses: code, title, lecturer, color
- timetable_entries: kind (class/lab/tutorial/study), code, title, venue, lecturer, day, start/end, color, weekly/one-off
- reminders: kind, title, course, due, priority, repeat, snoozed_until, completed_at
- reading_goals: course, minutes/session, sessions/week, days, time
- reading_sessions: scheduled_at, completed_at (powers streaks + progress)
- notifications: in-app notification center
- push_subscriptions: browser push devices
Every table is private to its owner.
