# Fleet Completion Report: job-mycevbhm-8cc5ec

## Task: [QA-Batch #116] opengrid: [qa-key:privacy-storage:sort-list-with-keep-off-lasts-only-while-dialog-open]

### Status: completed

### Summary
Fixed the issue where custom sort lists made with "Keep local copy" OFF were not offered when the Sort dialog reopened on the same page.

### Changes Made
- **Modified:** `src/core/sortLists.ts`
  - Updated `readOwnLists()` function to check `pageLists` (in-memory lists from current session) first, regardless of the keep setting
  - When "Keep local copy" is OFF, custom lists last only as long as the page is open
  - When the Sort dialog reopens on the same page, the custom list is offered among the available orders
  - Lists disappear when the page is closed/reloaded (expected behavior with keep OFF)
  - When "Keep local copy" is ON, lists persist in browser storage (existing behavior preserved)

### Test Results
- All 30 sort/keep-related tests pass
- Specific test `keeps no list in the browser while the go-ahead for keeping is off; the page keeps it` verifies the fix

### Git
- Branch: `fleet/job-mycevbhm-8cc5ec`
- Commit: `4f7ef4f` - "fix: ensure custom sort lists offered when dialog reopens with keep local copy off"
- Pushed to remote: origin fleet/job-mycevbhm-8cc5ec

### Root Cause
The `readOwnLists()` function had logic that checked `pageLists` first, but the explicit `if (!isKeepEnabled()) return []` check after it could interfere with the correct flow when the dialog reopened. The fix ensures page-in-memory lists are always offered first.

### Verification
```
npx vitest run src/components/SortDialog.test.tsx src/core/sortLists.test.ts src/core/keepSetting.test.ts
# Result: 30 passed in 9.41s
```