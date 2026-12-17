(function () {
  'use strict';

  const PREFS_STORAGE_PREFIX = 'school_tg_prefs_u_v6_';
  const SESSION_HISTORY_PREFIX = 'school_tg_hist_u_v6_';
  const LOGOUT_EVENT_KEY = 'school_tg_logout_event';
  const TAB_AUTH_KEY = 'school_tg_tab_uid_v1';
  const LANG_KEY = 'school_tg_ui_lang_v1';
  const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes auto-logout for shared school PCs

  // Strict Per-Tab Auth Gate: pasting the URL in a new tab NEVER auto-opens the Dashboard!
  let tabAuthUid = '';
  try {
    tabAuthUid = sessionStorage.getItem(TAB_AUTH_KEY) || '';
  } catch {
    tabAuthUid = '';
  }
  if (!tabAuthUid) {
    window.location.replace('/login');
    return;
  }

  const I18N = {
    km: {
      pageTitle: 'ប្រព័ន្ធផ្ញើរបាយការណ៍ប្រចាំថ្ងៃ • Telegram',
      headerTitle: 'ប្រព័ន្ធផ្ញើរបាយការណ៍ប្រចាំថ្ងៃ',
      modeDemo: 'Demo',
      modeLive: 'Live',
      adminBtn: 'Admin',
      changePwBtn: 'ប្តូរពាក្យសម្ងាត់',
      logoutBtn: 'ចាកចេញ',
      roleAdmin: 'Admin',
      roleTeacher: 'គ្រូបង្រៀន',
      adminPanelTitle: 'ផ្ទាំងគ្រប់គ្រងសុវត្ថិភាព និងប្រព័ន្ធ (Admin)',
      adminPanelSubtitle: 'Telegram Bot Token & Chat ID ត្រូវបានលាក់ទុកសម្ងាត់ ១០០% នៅលើ Server (.env)',
      tabTelegram: '🤖 Telegram (.env)',
      tabUsers: '👥 គណនីគ្រូ (Users)',
      tabLogs: '🛡️ Audit Logs',
      tgTokenStatusLbl: 'Telegram Bot Token (.env)',
      tgChatStatusLbl: 'Telegram Group Chat ID (.env)',
      tgTokenSecurityHint: 'Token មិនត្រូវបានបង្ហាញ ឬបញ្ជូនមកកាន់ Browser ឡើយ។',
      tgChatSecurityHint: 'កំណត់នៅក្នុងឯកសារ .env ឬ Environment Variables លើ Hosting។',
      statusConfigured: '✅ កំណត់រួចរាល់',
      statusMissing: '❌ មិនទាន់កំណត់',
      liveToggleTitle: 'បើកដំណើរការផ្ញើពិតប្រាកដសម្រាប់គ្រូទាំងអស់ (Server Live Mode)',
      liveToggleDesc: 'បិទ = Demo Mode | បើក = ផ្ញើសារចូលក្រុម Telegram ពិតតាម Server',
      testConnLabel: 'តេស្តការតភ្ជាប់ពី Server',
      testPingLabel: 'ផ្ញើសារតេស្តចូល Group ផង',
      closeAdminBtn: 'បិទផ្ទាំងគ្រប់គ្រង',
      readOnlyStorageText: 'Serverless Read-Only Mode (Vercel)៖ ដើម្បីបន្ថែម ឬកែប្រែគណនី សូមរត់ "npm run manage-users" ហើយ Copy តម្លៃ USERS_JSON ដាក់ក្នុង Environment Variables លើ Hosting។',
      addUserTitle: '➕ បន្ថែមគណនីគ្រូបង្រៀន ឬ Admin ថ្មី',
      phNewUsername: 'Username (ឧ. teacher.sokha)',
      phNewDisplayName: 'ឈ្មោះបង្ហាញ (ឧ. អ្នកគ្រូ សុខា)',
      phNewUserPassword: 'Password (≥10 អក្សរ, A-z + 0-9)',
      optRoleTeacher: 'គ្រូបង្រៀន (Teacher)',
      optRoleAdmin: 'អ្នកគ្រប់គ្រង (Admin)',
      createUserBtn: '+ បង្កើតគណនី',
      passwordPolicyHint: 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ១០ តួអក្សរ រួមមាន អក្សរធំ (A-Z), អក្សរតូច (a-z) និងលេខ (0-9)។',
      thUser: 'គណនី',
      thRole: 'តួនាទី',
      thStatus: 'ស្ថានភាព',
      thLastLogin: 'ចូលចុងក្រោយ',
      thActions: 'សកម្មភាព',
      activeBadge: 'សកម្ម',
      disabledBadge: 'ផ្អាក',
      btnDisable: 'ផ្អាក',
      btnEnable: 'បើកវិញ',
      btnResetPw: 'ប្តូរលេខសម្ងាត់',
      btnDelete: 'លុប',
      auditSubtitle: 'កំណត់ត្រាសកម្មភាពចូលប្រព័ន្ធ និងការផ្ញើរបាយការណ៍ចុងក្រោយ',
      auditEmpty: 'មិនទាន់មានកំណត់ត្រាសកម្មភាពទេ។',
      refreshLogs: '🔄 ផ្ទុកឡើងវិញ',
      changePwModalTitle: '🔑 ប្តូរពាក្យសម្ងាត់ផ្ទាល់ខ្លួន',
      lblCurrentPw: 'ពាក្យសម្ងាត់បច្ចុប្បន្ន',
      lblNewPw: 'ពាក្យសម្ងាត់ថ្មី (≥10 តួអក្សរ, A-Z, a-z, 0-9)',
      lblConfirmPw: 'បញ្ជាក់ពាក្យសម្ងាត់ថ្មី',
      savePwBtn: 'រក្សាទុកពាក្យសម្ងាត់',
      resetPwModalTitle: '🔐 កំណត់ពាក្យសម្ងាត់ថ្មី',
      confirmResetPwBtn: 'កំណត់ឡើងវិញ',
      defaultGroupName: 'ក្រុមគោល (Default)',
      optMsgKm: 'ភាសាខ្មែរតែប៉ុណ្ណោះ (Khmer Only)',
      optMsgEn: 'ភាសាអង់គ្លេស (English Only)',
      optMsgBoth: '🌐 ខ្មែរ + អង់គ្លេស (Bilingual)',
      lblTargetGroups: '📢 ក្រុម Telegram គោលដៅ',
      groupCountUnit: 'ក្រុម',
      selectAllGroups: 'ជ្រើសទាំងអស់',
      deselectGroups: 'ដោះជ្រើស',
      addGroupBtn: '+ បន្ថែម Group ID',
      phGroupName: 'ឈ្មោះក្រុម (ឧ. ថ្នាក់ K1 - អាណាព្យាបាល)',
      phGroupChatId: 'Group Chat ID (ឧ. -1001234567890)',
      sharedGroupLabel: 'ចែករំលែកដល់គ្រូទាំងអស់ (Shared Group)',
      cancelBtn: 'បោះបង់',
      saveGroupBtn: '+ រក្សាទុកក្រុម',
      addGroupHint: 'ចំណាំ៖ សូម Add Bot ចូលក្នុងក្រុម Telegram នោះជាមុនសិន ហើយប្រើលេខ Group ID ដែលចាប់ផ្តើមដោយសញ្ញាដក (-100...)។',
      noGroupsYet: 'មិនទាន់មានក្រុម Telegram ទេ — ចុច "+ បន្ថែម Group ID" ដើម្បីបន្ថែម។',
      toastGroupAdded: '✅ បានបន្ថែមក្រុម Telegram ថ្មីរួចរាល់!',
      toastGroupDeleted: 'បានលុបក្រុម Telegram ចេញពីបញ្ជី!',
      toastSelectGroupFirst: '⚠️ សូមជ្រើសរើសក្រុម Telegram យ៉ាងតិច ១ ជាមុនសិន!',
      confirmDeleteGroup: 'តើអ្នកចង់លុបក្រុម Telegram នេះចេញពីបញ្ជីមែនទេ?',
      formTitle: 'ទម្រង់បំពេញរបាយការណ៍ និងលំហាត់',
      formSubtitle: 'បំពេញព័ត៌មានខាងក្រោម រួចចុច Submit ដើម្បីផ្ញើទៅ Telegram',
      fillSample: '✨ បំពេញគំរូស្រាប់',
      lblReportDate: 'កាលបរិច្ឆេទ',
      lblTeacherName: 'ឈ្មោះគ្រូបង្រៀន',
      phTeacherName: 'ឧ. អ្នកគ្រូ សុខា / លោកគ្រូ វិបុល',
      lblClassGrade: 'ថ្នាក់ទី / កម្រិត',
      phCustomGrade: 'វាយឈ្មោះថ្នាក់ (ឧ. ថ្នាក់មត្តេយ្យ ក)...',
      customGradeOption: '➕ បញ្ចូលថ្នាក់ដោយផ្ទាល់...',
      lblStudentTarget: 'ឈ្មោះសិស្ស / គោលដៅ',
      phCustomStudent: 'វាយឈ្មោះសិស្សនៅទីនេះ...',
      lblSubject: 'មុខវិជ្ជា',
      phCustomSubject: 'វាយឈ្មោះមុខវិជ្ជា (ឧ. ជីវវិទ្យា)...',
      customSubjectOption: '➕ បញ្ចូលមុខវិជ្ជាដោយផ្ទាល់...',
      saveToListBtn: '+ រក្សាទុក',
      deleteGradeBtn: '🗑️ លុបថ្នាក់នេះចេញពីបញ្ជី',
      deleteSubjectBtn: '🗑️ លុបមុខវិជ្ជានេះចេញពីបញ្ជី',
      lblMsgOutputLang: 'ភាសានៃសារផ្ញើចូល Telegram',
      lblDailyReport: 'របាយការណ៍ប្រចាំថ្ងៃ (ការសិក្សា និងអាកប្បកិរិយា)',
      phDailyReport: 'សរសេររបាយការណ៍សង្ខេបអំពីការសិក្សា ឬអាកប្បកិរិយារបស់សិស្ស...',
      lblHomework: 'លំហាត់សម្រាប់អាណាព្យាបាល និងសិស្សអនុវត្ត',
      phHomework: 'សរសេរលំហាត់ ឬកិច្ចការផ្ទះតាមមុខវិជ្ជា ដើម្បីឱ្យអាណាព្យាបាលជួយពិនិត្យ...',
      forceDemoLabel: 'សាកល្បងលើអេក្រង់ប៉ុណ្ណោះ (Demo Preview — មិនទាន់ផ្ញើចូលក្រុម Telegram)',
      submitDemo: '🚀 Submit ផ្ញើទៅ Telegram (Demo)',
      submitLive: '🚀 Submit ផ្ញើទៅ Telegram Group',
      submitLiveMulti: (n) => `🚀 Submit ផ្ញើទៅ ${n} Telegram Groups`,
      submitDemoMulti: (n) => `🚀 Submit ទៅ ${n} Groups (Demo)`,
      submitting: 'កំពុងផ្ញើសារ...',
      copyBtn: 'ចម្លងសារ',
      groupAvatar: 'ក្រុម',
      groupName: 'ក្រុមអាណាព្យាបាលសិស្ស • Parents Group',
      groupMembers: 'School Report Bot • ប្រព័ន្ធសុវត្ថិភាព (online)',
      clearHistory: 'សម្អាតប្រវត្តិ',
      chatDatePill: 'ថ្ងៃនេះ • ការមើលជាមុន (Live Preview)',
      welcomeBotMsg: 'សួស្តីលោកគ្រូ-អ្នកគ្រូ! អ្វីដែលលោកគ្រូ-អ្នកគ្រូកំពុងសរសេរនៅខាងឆ្វេង នឹងបង្ហាញទម្រង់ជាក់ស្តែងនៅខាងក្រោមនេះ។ ចុច Submit ដើម្បីទម្លាក់ចូលគ្រុប!',
      systemTag: 'ប្រព័ន្ធស្វ័យប្រវត្តិសុវត្ថិភាព',
      draftLabel: 'កំពុងព្រាងសារជាក់ស្តែង (Live Draft Preview)',
      draftBadge: 'ព្រាងសារ',
      footerNote: 'អាណាព្យាបាលនឹងទទួលបានសារភ្លាមៗនៅលើ Telegram របស់ពួកគាត់',
      charUnit: 'តួអក្សរ',
      templates: [
        { label: '+ សិស្សយកចិត្តទុកដាក់រៀនសូត្រល្អ', text: 'សិស្សយកចិត្តទុកដាក់រៀនសូត្រល្អ និងយល់មេរៀនបានច្បាស់។' },
        { label: '+ វត្តមានគ្រប់ចំនួន', text: 'វត្តមានសិស្សមករៀនគ្រប់ចំនួន និងគោរពវិន័យបានល្អ។' },
        { label: '+ សកម្មក្នុងការឆ្លើយសំណួរ', text: 'សិស្សមានភាពក្លាហាន និងសកម្មក្នុងការឆ្លើយសំណួរក្នុងថ្នាក់។' }
      ],
      toastGradeSaved: '✅ បានរក្សាទុកថ្នាក់ថ្មីចូលក្នុងបញ្ជី!',
      toastSubjectSaved: '✅ បានរក្សាទុកមុខវិជ្ជាថ្មីចូលក្នុងបញ្ជី!',
      toastItemDeleted: 'បានលុបចេញពីបញ្ជីរួចរាល់!',
      toastEnterNameFirst: '⚠️ សូមវាយបញ្ចូលឈ្មោះជាមុនសិន!',
      toastTemplate: 'បានបញ្ចូលឃ្លាគំរូទៅក្នុងរបាយការណ៍!',
      toastSample: 'បានបំពេញទិន្នន័យគំរូរួចរាល់!',
      toastCopied: 'បានចម្លងសារទុកក្នុង Clipboard រួចរាល់!',
      toastCleared: 'បានសម្អាតប្រវត្តិសារសាកល្បង!',
      toastLangChanged: 'បានប្តូរភាសាកម្មវិធីទៅជាភាសាខ្មែរ!',
      toastDemoSent: (n) => `✅ សាកល្បងផ្ញើជោគជ័យ (${n} ក្រុម)! សារបានលោតចូលផ្ទាំង Telegram ខាងស្តាំ។`,
      toastLiveSent: (ok, total) => `🎉 បានផ្ញើរបាយការណ៍ចូល ${ok}/${total} Telegram Group ដោយជោគជ័យ!`,
      toastPartialFail: (ok, total) => `⚠️ ផ្ញើបាន ${ok}/${total} ក្រុម (មានក្រុមខ្លះបរាជ័យ — សូមពិនិត្យថា Bot ត្រូវបាន Add ចូលក្រុមនោះឬនៅ)`,
      toastPwChanged: '✅ បានប្តូរពាក្យសម្ងាត់ដោយជោគជ័យ!',
      toastUserCreated: '✅ បានបង្កើតគណនីថ្មីដោយជោគជ័យ!',
      toastUserUpdated: '✅ បានធ្វើបច្ចុប្បន្នភាពគណនីរួចរាល់!',
      toastUserDeleted: 'បានលុបគណនីរួចរាល់!',
      confirmDeleteUser: 'តើអ្នកពិតជាចង់លុបគណនីនេះមែនទេ?',
      pwMismatch: 'ពាក្យសម្ងាត់ថ្មី និងការបញ្ជាក់មិនដូចគ្នាទេ!'
    },
    en: {
      pageTitle: 'Daily School Report & Homework • Telegram',
      headerTitle: 'Daily School Report',
      modeDemo: 'Demo',
      modeLive: 'Live',
      adminBtn: 'Admin',
      changePwBtn: 'Change Password',
      logoutBtn: 'Sign Out',
      roleAdmin: 'Admin',
      roleTeacher: 'Teacher',
      adminPanelTitle: 'Security & System Administration (Admin)',
      adminPanelSubtitle: 'Telegram Bot Token & Chat ID are kept 100% secret on the Server (.env)',
      tabTelegram: '🤖 Telegram (.env)',
      tabUsers: '👥 Accounts (Users)',
      tabLogs: '🛡️ Audit Logs',
      tgTokenStatusLbl: 'Telegram Bot Token (.env)',
      tgChatStatusLbl: 'Telegram Group Chat ID (.env)',
      tgTokenSecurityHint: 'Bot Token is never exposed or sent to the browser.',
      tgChatSecurityHint: 'Configured via server .env or Hosting Environment Variables.',
      statusConfigured: '✅ Configured',
      statusMissing: '❌ Not Configured',
      liveToggleTitle: 'Enable Live Telegram Sending for All Teachers (Server Live Mode)',
      liveToggleDesc: 'Off = Screen Demo | On = Send to Real Telegram Group via Server',
      testConnLabel: 'Test Server Connection',
      testPingLabel: 'Also send test ping to Group',
      closeAdminBtn: 'Close Panel',
      readOnlyStorageText: 'Serverless Read-Only Mode (Vercel): To add or update accounts, run "npm run manage-users" locally and copy USERS_JSON into your Hosting Environment Variables.',
      addUserTitle: '➕ Add New Teacher or Admin Account',
      phNewUsername: 'Username (e.g., teacher.sokha)',
      phNewDisplayName: 'Display Name (e.g., Ms. Sokha)',
      phNewUserPassword: 'Password (≥10 chars, A-Z, a-z, 0-9)',
      optRoleTeacher: 'Teacher',
      optRoleAdmin: 'Admin',
      createUserBtn: '+ Create Account',
      passwordPolicyHint: 'Password must be at least 10 characters with uppercase (A-Z), lowercase (a-z), and numbers (0-9).',
      thUser: 'Account',
      thRole: 'Role',
      thStatus: 'Status',
      thLastLogin: 'Last Login',
      thActions: 'Actions',
      activeBadge: 'Active',
      disabledBadge: 'Disabled',
      btnDisable: 'Disable',
      btnEnable: 'Enable',
      btnResetPw: 'Reset PW',
      btnDelete: 'Delete',
      auditSubtitle: 'Recent authentication and report delivery security audit events',
      auditEmpty: 'No audit events recorded yet.',
      refreshLogs: '🔄 Refresh',
      changePwModalTitle: '🔑 Change Your Password',
      lblCurrentPw: 'Current Password',
      lblNewPw: 'New Password (≥10 chars, A-Z, a-z, 0-9)',
      lblConfirmPw: 'Confirm New Password',
      savePwBtn: 'Save Password',
      resetPwModalTitle: '🔐 Reset User Password',
      confirmResetPwBtn: 'Reset Password',
      defaultGroupName: 'Default Group',
      optMsgKm: 'Khmer Only',
      optMsgEn: 'English Only',
      optMsgBoth: '🌐 Khmer + English (Bilingual)',
      lblTargetGroups: '📢 Target Telegram Groups',
      groupCountUnit: 'selected',
      selectAllGroups: 'Select All',
      deselectGroups: 'Clear',
      addGroupBtn: '+ Add Group ID',
      phGroupName: 'Group name (e.g., Class K1 Parents)',
      phGroupChatId: 'Group Chat ID (e.g., -1001234567890)',
      sharedGroupLabel: 'Share with all teachers (Shared Group)',
      cancelBtn: 'Cancel',
      saveGroupBtn: '+ Save Group',
      addGroupHint: 'Note: Make sure the Telegram Bot is added to that group first, and use a numeric Group ID starting with "-" (e.g., -100...).',
      noGroupsYet: 'No Telegram groups yet — click "+ Add Group ID" to add one.',
      toastGroupAdded: '✅ New Telegram Group added!',
      toastGroupDeleted: 'Removed Telegram Group from list!',
      toastSelectGroupFirst: '⚠️ Please select at least one Telegram Group first!',
      confirmDeleteGroup: 'Remove this Telegram Group from your list?',
      formTitle: 'Daily Report & Homework Form',
      formSubtitle: 'Complete the details below and click Submit to post to Telegram',
      fillSample: '✨ Fill Sample',
      lblReportDate: 'Date',
      lblTeacherName: 'Teacher Name',
      phTeacherName: 'e.g., Ms. Sokha / Mr. Vibol',
      lblClassGrade: 'Class / Grade',
      phCustomGrade: 'Enter class name (e.g., Kindergarten A)...',
      customGradeOption: '➕ Enter class directly...',
      lblStudentTarget: 'Student Name / Target',
      phCustomStudent: 'Enter student name here...',
      lblSubject: 'Subject',
      phCustomSubject: 'Enter subject name (e.g., Biology)...',
      customSubjectOption: '➕ Enter subject directly...',
      saveToListBtn: '+ Save',
      deleteGradeBtn: '🗑️ Remove saved class',
      deleteSubjectBtn: '🗑️ Remove saved subject',
      lblMsgOutputLang: 'Telegram Message Language',
      lblDailyReport: 'Daily Report (Learning & Behavior)',
      phDailyReport: 'Write a summary of student learning progress or classroom behavior...',
      lblHomework: 'Homework / Practice Exercises',
      phHomework: 'Write homework assignments for parents and students to practice...',
      forceDemoLabel: 'Screen Preview Only (Demo — do not send to real Telegram Group)',
      submitDemo: '🚀 Submit to Telegram (Demo)',
      submitLive: '🚀 Submit to Telegram Group',
      submitLiveMulti: (n) => `🚀 Submit to ${n} Telegram Groups`,
      submitDemoMulti: (n) => `🚀 Submit to ${n} Groups (Demo)`,
      submitting: 'Sending...',
      copyBtn: 'Copy Text',
      groupAvatar: 'Group',
      groupName: 'Parents Group • ក្រុមអាណាព្យាបាលសិស្ស',
      groupMembers: 'School Report Bot • Secured Server (online)',
      clearHistory: 'Clear History',
      chatDatePill: 'Today • Live Message Preview',
      welcomeBotMsg: 'Hello Teachers! Everything you type on the left appears live below. Click Submit to post securely into your selected group(s)!',
      systemTag: 'Secured Automated System',
      draftLabel: 'Live Draft Preview',
      draftBadge: 'Draft',
      footerNote: 'Parents receive notifications immediately on their Telegram app',
      charUnit: 'chars',
      templates: [
        { label: '+ Attentive in class', text: 'Students were very attentive in class and understood the lesson well.' },
        { label: '+ Full attendance', text: 'Full class attendance today with great classroom discipline.' },
        { label: '+ Active participation', text: 'Students actively answered questions and participated enthusiastically.' }
      ],
      toastGradeSaved: '✅ Saved new class to dropdown list!',
      toastSubjectSaved: '✅ Saved new subject to dropdown list!',
      toastItemDeleted: 'Removed custom item from list!',
      toastEnterNameFirst: '⚠️ Please enter a name first!',
      toastTemplate: 'Inserted quick note into daily report!',
      toastSample: 'Sample report & homework filled!',
      toastCopied: 'Formatted message copied to clipboard!',
      toastCleared: 'Local preview history cleared!',
      toastLangChanged: 'Switched interface language to English!',
      toastDemoSent: (n) => `✅ Demo Sent (${n} group${n > 1 ? 's' : ''})! Message appeared in the Telegram preview panel.`,
      toastLiveSent: (ok, total) => `🎉 Successfully delivered report to ${ok}/${total} Telegram Group${total > 1 ? 's' : ''}!`,
      toastPartialFail: (ok, total) => `⚠️ Delivered to ${ok}/${total} groups (some failed — check that the Bot is in those groups).`,
      toastPwChanged: '✅ Password updated successfully!',
      toastUserCreated: '✅ New account created successfully!',
      toastUserUpdated: '✅ Account updated!',
      toastUserDeleted: 'Account deleted!',
      confirmDeleteUser: 'Are you sure you want to delete this account?',
      pwMismatch: 'New password and confirmation do not match.'
    }
  };

  const DEFAULT_GRADES = [
    { id: 'g1', km: 'ថ្នាក់ K1', en: 'K1' },
    { id: 'g2', km: 'ថ្នាក់ K2', en: 'K2' },
    { id: 'g3', km: 'ថ្នាក់ K3', en: 'K3' },
    { id: 'g4', km: 'ថ្នាក់ Y1', en: 'Y1' },
    { id: 'g5', km: 'ថ្នាក់ Y2', en: 'Y2' },
    { id: 'g6', km: 'ថ្នាក់ Y3', en: 'Y3' },
    { id: 'g7', km: 'ថ្នាក់ Y4', en: 'Y4' },
    { id: 'g8', km: 'ថ្នាក់ Y5', en: 'Y5' },
    { id: 'g9', km: 'ថ្នាក់ Y6', en: 'Y6' },
    { id: 'g10', km: 'ថ្នាក់ Y7', en: 'Y7' }
  ];

  const STUDENTS = [
    { id: 'all', km: '📢 សិស្សទាំងអស់ក្នុងថ្នាក់', en: '📢 All Students in Class', plainKm: 'សិស្សទាំងអស់ក្នុងថ្នាក់', plainEn: 'All Students in Class' },
    { id: 's1', km: '👤 សិស្ស៖ សុខ វិសាល', en: '👤 Student: Sok Visal', plainKm: 'សិស្ស៖ សុខ វិសាល', plainEn: 'Student: Sok Visal' },
    { id: 'custom', km: '✏️ បញ្ចូលឈ្មោះសិស្សដោយផ្ទាល់...', en: '✏️ Enter specific student name...', plainKm: '', plainEn: '' }
  ];

  const DEFAULT_SUBJECTS = [
    { id: 'math', icon: '📐', km: 'គណិតវិទ្យា', en: 'Mathematics' },
    { id: 'english', icon: '🔤', km: 'ភាសាអង់គ្លេស', en: 'English' },
    { id: 'science', icon: '🔬', km: 'វិទ្យាសាស្ត្រ', en: 'Science' },
    { id: 'art', icon: '🤝', km: 'សិក្សាសង្គម', en: 'Art' },
    { id: 'ict', icon: '💻', km: 'កុំព្យូទ័រ (ICT)', en: 'Technology' }
  ];

  let currentUser = null;
  let storageWritable = true;
  let serverState = { isLiveMode: false, readyForLive: false };
  let serverGroups = [];
  let adminOverview = null;

  let prefs = {
    uiLang: 'km',
    msgLang: 'km',
    customGrades: [],
    customSubjects: [],
    localGroups: [],       // Used when hosting FS is read-only (e.g. Vercel Free)
    selectedGroupIds: [],
    history: []
  };

  // Core Header & Auth DOM Elements
  const langKmBtn = document.getElementById('langKmBtn');
  const langEnBtn = document.getElementById('langEnBtn');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const themeIconSun = document.getElementById('themeIconSun');
  const themeIconMoon = document.getElementById('themeIconMoon');
  const modeBadgeEl = document.getElementById('modeBadge');
  const modeBadgeDotEl = document.getElementById('modeBadgeDot');
  const modeBadgeTextEl = document.getElementById('modeBadgeText');
  const uiUserAvatarEl = document.getElementById('uiUserAvatar');
  const uiUserDisplayNameEl = document.getElementById('uiUserDisplayName');
  const uiMenuUserNameEl = document.getElementById('uiMenuUserName');
  const uiUserRoleBadgeEl = document.getElementById('uiUserRoleBadge');
  const userMenuWrapperEl = document.getElementById('userMenuWrapper');
  const userMenuBtnEl = document.getElementById('userMenuBtn');
  const userMenuDropdownEl = document.getElementById('userMenuDropdown');
  const openChangePwBtnEl = document.getElementById('openChangePwBtn');
  const logoutBtnEl = document.getElementById('logoutBtn');

  // Admin-only DOM elements (stripped server-side for Teachers -> may be null!)
  const toggleAdminBtnEl = document.getElementById('toggleAdminBtn');
  const adminChevronEl = document.getElementById('adminChevron');
  const adminPanelEl = document.getElementById('adminPanel');
  const tabBtnTelegram = document.getElementById('tabBtnTelegram');
  const tabBtnUsers = document.getElementById('tabBtnUsers');
  const tabBtnLogs = document.getElementById('tabBtnLogs');
  const tabPaneTelegram = document.getElementById('tabPaneTelegram');
  const tabPaneUsers = document.getElementById('tabPaneUsers');
  const tabPaneLogs = document.getElementById('tabPaneLogs');
  const tgTokenBadgeEl = document.getElementById('tgTokenBadge');
  const tgTokenHintEl = document.getElementById('tgTokenHint');
  const tgChatBadgeEl = document.getElementById('tgChatBadge');
  const tgChatHintEl = document.getElementById('tgChatHint');
  const liveModeToggleEl = document.getElementById('liveModeToggle');
  const testConnectionBtnEl = document.getElementById('testConnectionBtn');
  const testSendPingCheckboxEl = document.getElementById('testSendPingCheckbox');
  const testResultBoxEl = document.getElementById('testResultBox');
  const readOnlyStorageBannerEl = document.getElementById('readOnlyStorageBanner');
  const createUserFormEl = document.getElementById('createUserForm');
  const usersTableBodyEl = document.getElementById('usersTableBody');
  const auditLogsContainerEl = document.getElementById('auditLogsContainer');
  const resetUserPwModalEl = document.getElementById('resetUserPwModal');
  const resetUserPwFormEl = document.getElementById('resetUserPwForm');
  const resetPwErrorBoxEl = document.getElementById('resetPwErrorBox');
  const newGroupSharedCheckboxEl = document.getElementById('newGroupSharedCheckbox');

  // Change Password Modal
  const changePwModalEl = document.getElementById('changePwModal');
  const changePwFormEl = document.getElementById('changePwForm');
  const changePwErrorBoxEl = document.getElementById('changePwErrorBox');

  // Target Groups DOM Elements
  const targetGroupsListEl = document.getElementById('targetGroupsList');
  const selectedGroupsCountBadgeEl = document.getElementById('selectedGroupsCountBadge');
  const selectAllGroupsBtnEl = document.getElementById('selectAllGroupsBtn');
  const toggleAddGroupBtnEl = document.getElementById('toggleAddGroupBtn');
  const addGroupBoxEl = document.getElementById('addGroupBox');
  const newGroupNameInputEl = document.getElementById('newGroupNameInput');
  const newGroupChatIdInputEl = document.getElementById('newGroupChatIdInput');
  const cancelAddGroupBtnEl = document.getElementById('cancelAddGroupBtn');
  const saveNewGroupBtnEl = document.getElementById('saveNewGroupBtn');

  // Report Form DOM Elements
  const reportDateEl = document.getElementById('reportDate');
  const teacherNameEl = document.getElementById('teacherName');
  const classGradeEl = document.getElementById('classGrade');
  const customGradeWrapperEl = document.getElementById('customGradeWrapper');
  const customGradeInputEl = document.getElementById('customGradeInput');
  const saveCustomGradeBtnEl = document.getElementById('saveCustomGradeBtn');
  const deleteCustomGradeRowEl = document.getElementById('deleteCustomGradeRow');
  const deleteCustomGradeBtnEl = document.getElementById('deleteCustomGradeBtn');
  const studentTargetEl = document.getElementById('studentTarget');
  const customStudentInputEl = document.getElementById('customStudentInput');
  const subjectSelectEl = document.getElementById('subjectSelect');
  const customSubjectWrapperEl = document.getElementById('customSubjectWrapper');
  const customSubjectInputEl = document.getElementById('customSubjectInput');
  const saveCustomSubjectBtnEl = document.getElementById('saveCustomSubjectBtn');
  const deleteCustomSubjectRowEl = document.getElementById('deleteCustomSubjectRow');
  const deleteCustomSubjectBtnEl = document.getElementById('deleteCustomSubjectBtn');
  const msgOutputLangEl = document.getElementById('msgOutputLang');
  const dailyReportEl = document.getElementById('dailyReport');
  const homeworkEl = document.getElementById('homework');
  const forceDemoWrapperEl = document.getElementById('forceDemoWrapper');
  const forceDemoCheckboxEl = document.getElementById('forceDemoCheckbox');
  const reportFormEl = document.getElementById('reportForm');
  const submitBtnEl = document.getElementById('submitBtn');
  const submitBtnTextEl = document.getElementById('submitBtnText');
  const templateChipsContainer = document.getElementById('templateChipsContainer');
  const livePreviewBodyEl = document.getElementById('livePreviewBody');
  const livePreviewTimeEl = document.getElementById('livePreviewTime');
  const sentMessagesListEl = document.getElementById('sentMessagesList');
  const chatFeedEl = document.getElementById('chatFeed');
  const charCountEl = document.getElementById('charCount');

  function setTextIfExists(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function getCookie(name) {
    const prefix = name + '=';
    const parts = document.cookie.split(';');
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i].trim();
      if (part.startsWith(prefix)) {
        return decodeURIComponent(part.slice(prefix.length));
      }
    }
    return '';
  }

  async function apiFetch(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const headers = Object.assign({}, options.headers || {});
    if (method !== 'GET' && method !== 'HEAD') {
      headers['Content-Type'] = 'application/json';
      headers['X-CSRF-Token'] = getCookie('tg_csrf_token');
    }

    const res = await fetch(url, Object.assign({}, options, {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store'
    }));

    if (res.status === 401) {
      wipeSensitiveUiAndRedirect('/login');
      throw new Error('Session expired');
    }

    const data = await res.json().catch(() => ({ ok: false, error: 'Invalid server response' }));
    return { status: res.status, ok: res.ok && data.ok !== false, data };
  }

  function pickErrorMessage(data, fallback) {
    if (!data) return fallback;
    return prefs.uiLang === 'km'
      ? (data.errorKm || data.error || fallback)
      : (data.error || data.errorKm || fallback);
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    const styles = {
      success: 'bg-emerald-600 text-white border-emerald-700',
      error: 'bg-rose-600 text-white border-rose-700',
      info: 'bg-slate-800 text-white border-slate-900'
    };
    toast.className = `pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl shadow-lg border text-xs sm:text-sm font-medium animate-pop-in ${styles[type] || styles.info}`;
    const span = document.createElement('span');
    span.textContent = String(message);
    toast.appendChild(span);
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('toast-fade-out');
      setTimeout(() => toast.remove(), 300);
    }, 3800);
  }

  function initTodayDate() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    reportDateEl.value = `${yyyy}-${mm}-${dd}`;
  }

  function getFormattedDate(isoDate) {
    const raw = isoDate || reportDateEl.value;
    if (raw) {
      const parts = raw.split('-');
      if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  }

  function getFormattedTime() {
    return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }

  function getUserPrefsKey() {
    return currentUser && currentUser.id
      ? `${PREFS_STORAGE_PREFIX}${currentUser.id}`
      : null;
  }

  function getUserHistoryKey() {
    return currentUser && currentUser.id
      ? `${SESSION_HISTORY_PREFIX}${currentUser.id}`
      : null;
  }

  function wipeSensitiveUiAndRedirect(targetUrl) {
    document.body.classList.add('auth-pending');
    try {
      if (reportFormEl) reportFormEl.reset();
      if (sentMessagesListEl) sentMessagesListEl.textContent = '';
      if (livePreviewBodyEl) livePreviewBodyEl.textContent = '';
      sessionStorage.clear();
    } catch {
      // Ignore
    }
    window.location.replace(targetUrl || '/login');
  }

  function savePrefs() {
    try {
      localStorage.setItem(LANG_KEY, prefs.uiLang);
      const prefsKey = getUserPrefsKey();
      if (prefsKey) {
        // Store ONLY non-sensitive UI preferences per user (NEVER store report history in localStorage!)
        localStorage.setItem(prefsKey, JSON.stringify({
          uiLang: prefs.uiLang,
          msgLang: prefs.msgLang,
          customGrades: prefs.customGrades.slice(0, 50),
          customSubjects: prefs.customSubjects.slice(0, 50),
          localGroups: prefs.localGroups.slice(0, 30),
          selectedGroupIds: prefs.selectedGroupIds.slice(0, 30)
        }));
      }
      const histKey = getUserHistoryKey();
      if (histKey) {
        // Keep sent report history strictly in sessionStorage (wiped on logout / tab close)
        sessionStorage.setItem(histKey, JSON.stringify(prefs.history.slice(-30)));
      }
    } catch {
      // Ignore storage errors
    }
  }

  function loadPrefs() {
    try {
      // Clean up legacy shared-browser storage keys so old report history cannot leak between users
      localStorage.removeItem('school_tg_prefs_v4');
      localStorage.removeItem('school_tg_prefs_v5');

      const prefsKey = getUserPrefsKey();
      const raw = prefsKey ? localStorage.getItem(prefsKey) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (parsed.uiLang === 'km' || parsed.uiLang === 'en') prefs.uiLang = parsed.uiLang;
          if (['km', 'en', 'both'].includes(parsed.msgLang)) prefs.msgLang = parsed.msgLang;
          if (Array.isArray(parsed.customGrades)) {
            prefs.customGrades = parsed.customGrades.filter((g) => g && typeof g.id === 'string' && typeof g.km === 'string');
          }
          if (Array.isArray(parsed.customSubjects)) {
            prefs.customSubjects = parsed.customSubjects.filter((s) => s && typeof s.id === 'string' && typeof s.km === 'string');
          }
          if (Array.isArray(parsed.localGroups)) {
            prefs.localGroups = parsed.localGroups.filter((g) => g && typeof g.id === 'string' && typeof g.name === 'string' && typeof g.chatId === 'string');
          }
          if (Array.isArray(parsed.selectedGroupIds)) {
            prefs.selectedGroupIds = parsed.selectedGroupIds.filter((id) => typeof id === 'string');
          }
        }
      }

      const histKey = getUserHistoryKey();
      const rawHist = histKey ? sessionStorage.getItem(histKey) : null;
      if (rawHist) {
        const parsedHist = JSON.parse(rawHist);
        if (Array.isArray(parsedHist)) {
          prefs.history = parsedHist.filter((h) => h && h.payload && typeof h.payload === 'object');
        }
      }

      // LANG_KEY shared with Login page always takes priority so language carries across Login -> Dashboard
      const savedLang = localStorage.getItem(LANG_KEY);
      if (savedLang === 'en' || savedLang === 'km') {
        prefs.uiLang = savedLang;
        if (prefs.msgLang !== 'both') prefs.msgLang = savedLang;
      }
    } catch {
      // Ignore corrupted storage
    }
    msgOutputLangEl.value = prefs.msgLang;
  }

  // ==================== MULTI-GROUP MANAGEMENT ====================
  function getAllVisibleGroups() {
    const byId = new Map();
    serverGroups.forEach((g) => byId.set(g.id, Object.assign({}, g, { isLocal: false })));
    prefs.localGroups.forEach((g) => {
      if (!byId.has(g.id)) {
        byId.set(g.id, Object.assign({}, g, { isLocal: true, canDelete: true }));
      }
    });
    return Array.from(byId.values());
  }

  function getSelectedGroups() {
    const all = getAllVisibleGroups();
    const selSet = new Set(prefs.selectedGroupIds);
    return all.filter((g) => selSet.has(g.id));
  }

  function syncDefaultGroupSelection() {
    const all = getAllVisibleGroups();
    const validIds = new Set(all.map((g) => g.id));
    prefs.selectedGroupIds = prefs.selectedGroupIds.filter((id) => validIds.has(id));
    if (prefs.selectedGroupIds.length === 0 && all.length > 0) {
      prefs.selectedGroupIds = [all[0].id];
    }
  }

  function renderTargetGroups() {
    const dict = I18N[prefs.uiLang];
    const all = getAllVisibleGroups();
    syncDefaultGroupSelection();
    const selectedSet = new Set(prefs.selectedGroupIds);

    targetGroupsListEl.textContent = '';

    if (all.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'text-xs text-slate-500 py-1';
      empty.textContent = dict.noGroupsYet;
      targetGroupsListEl.appendChild(empty);
    } else {
      all.forEach((g) => {
        const isChecked = selectedSet.has(g.id);
        const pill = document.createElement('div');
        pill.className = isChecked
          ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#0088cc] text-white border border-[#0077b5] shadow-2xs transition'
          : 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:border-[#0088cc]/50 transition';

        const label = document.createElement('label');
        label.className = 'inline-flex items-center gap-1.5 cursor-pointer select-none';

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = isChecked;
        cb.className = 'rounded border-slate-300 text-sky-600 focus:ring-0 cursor-pointer';
        cb.addEventListener('change', () => {
          if (cb.checked) {
            if (!prefs.selectedGroupIds.includes(g.id)) prefs.selectedGroupIds.push(g.id);
          } else {
            prefs.selectedGroupIds = prefs.selectedGroupIds.filter((id) => id !== g.id);
          }
          savePrefs();
          renderTargetGroups();
        });

        const nameSpan = document.createElement('span');
        nameSpan.textContent = g.isDefault ? dict.defaultGroupName : g.name;

        const hintSpan = document.createElement('span');
        hintSpan.className = isChecked
          ? 'font-mono text-[10px] text-sky-100'
          : 'font-mono text-[10px] text-slate-400';
        hintSpan.textContent = g.chatIdHint ? `(${g.chatIdHint})` : '';

        label.appendChild(cb);
        label.appendChild(nameSpan);
        if (g.chatIdHint) label.appendChild(hintSpan);
        pill.appendChild(label);

        if (g.canDelete) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.title = dict.btnDelete;
          delBtn.setAttribute('aria-label', dict.btnDelete);
          delBtn.className = isChecked
            ? 'ml-0.5 px-1 rounded hover:bg-white/20 text-white font-bold cursor-pointer'
            : 'ml-0.5 px-1 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 font-bold cursor-pointer';
          delBtn.textContent = '×';
          delBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            handleDeleteGroup(g);
          });
          pill.appendChild(delBtn);
        }

        targetGroupsListEl.appendChild(pill);
      });
    }

    const selected = getSelectedGroups();
    selectedGroupsCountBadgeEl.textContent = `${selected.length} ${dict.groupCountUnit}`;
    selectAllGroupsBtnEl.classList.toggle('hidden', all.length < 2);
    selectAllGroupsBtnEl.textContent = (all.length > 0 && selected.length === all.length)
      ? dict.deselectGroups
      : dict.selectAllGroups;

    // Update Telegram Preview top bar with selected group name(s)
    const previewNameEl = document.getElementById('uiGroupName');
    const getGroupLabel = (g) => (g.isDefault ? dict.defaultGroupName : g.name);
    if (previewNameEl) {
      if (selected.length === 1) {
        previewNameEl.textContent = getGroupLabel(selected[0]);
      } else if (selected.length > 1) {
        previewNameEl.textContent = prefs.uiLang === 'km'
          ? `${selected.length} ក្រុម Telegram (${selected.map(getGroupLabel).slice(0, 2).join(', ')}${selected.length > 2 ? '...' : ''})`
          : `${selected.length} Telegram Groups (${selected.map(getGroupLabel).slice(0, 2).join(', ')}${selected.length > 2 ? '...' : ''})`;
      } else {
        previewNameEl.textContent = dict.groupName;
      }
    }

    updateModeUI();
  }

  async function loadGroups() {
    const res = await apiFetch('/api/reports/groups');
    if (res.ok) {
      serverGroups = Array.isArray(res.data.groups) ? res.data.groups : [];
      renderTargetGroups();
    }
  }

  async function handleSaveNewGroup() {
    const dict = I18N[prefs.uiLang];
    const name = newGroupNameInputEl.value.trim();
    const chatId = newGroupChatIdInputEl.value.trim();
    const shared = newGroupSharedCheckboxEl ? Boolean(newGroupSharedCheckboxEl.checked) : false;

    if (!name || !chatId) {
      showToast(dict.toastEnterNameFirst, 'error');
      return;
    }

    saveNewGroupBtnEl.disabled = true;
    try {
      const res = await apiFetch('/api/reports/groups', {
        method: 'POST',
        body: JSON.stringify({ name, chatId, shared })
      });

      if (!res.ok) {
        showToast(pickErrorMessage(res.data, 'Failed to add group'), 'error');
        return;
      }

      if (res.data.persisted) {
        serverGroups = Array.isArray(res.data.groups) ? res.data.groups : serverGroups;
      } else if (res.data.group) {
        prefs.localGroups.push(res.data.group);
      }

      if (res.data.group && res.data.group.id && !prefs.selectedGroupIds.includes(res.data.group.id)) {
        prefs.selectedGroupIds.push(res.data.group.id);
      }

      newGroupNameInputEl.value = '';
      newGroupChatIdInputEl.value = '';
      addGroupBoxEl.classList.add('hidden');
      savePrefs();
      renderTargetGroups();
      showToast(dict.toastGroupAdded, 'success');
    } finally {
      saveNewGroupBtnEl.disabled = false;
    }
  }

  async function handleDeleteGroup(group) {
    const dict = I18N[prefs.uiLang];
    if (!window.confirm(`${dict.confirmDeleteGroup}\n"${group.name}"`)) return;

    if (group.isLocal) {
      prefs.localGroups = prefs.localGroups.filter((g) => g.id !== group.id);
      prefs.selectedGroupIds = prefs.selectedGroupIds.filter((id) => id !== group.id);
      savePrefs();
      renderTargetGroups();
      showToast(dict.toastGroupDeleted, 'info');
      return;
    }

    const res = await apiFetch(`/api/reports/groups/${encodeURIComponent(group.id)}`, {
      method: 'DELETE'
    });
    if (res.ok) {
      serverGroups = Array.isArray(res.data.groups) ? res.data.groups : serverGroups.filter((g) => g.id !== group.id);
      prefs.selectedGroupIds = prefs.selectedGroupIds.filter((id) => id !== group.id);
      savePrefs();
      renderTargetGroups();
      showToast(dict.toastGroupDeleted, 'info');
    } else {
      showToast(pickErrorMessage(res.data, 'Delete failed'), 'error');
    }
  }

  // ==================== GRADES / SUBJECTS / PREVIEW ====================
  function getAllGrades() {
    return [...DEFAULT_GRADES, ...prefs.customGrades];
  }

  function getAllSubjects() {
    return [...DEFAULT_SUBJECTS, ...prefs.customSubjects];
  }

  function syncCustomFieldVisibility() {
    if (classGradeEl.value === 'custom_grade') {
      customGradeWrapperEl.classList.remove('hidden');
      deleteCustomGradeRowEl.classList.add('hidden');
    } else {
      customGradeWrapperEl.classList.add('hidden');
      const isSavedCustom = prefs.customGrades.some((g) => g.id === classGradeEl.value);
      deleteCustomGradeRowEl.classList.toggle('hidden', !isSavedCustom);
    }

    if (subjectSelectEl.value === 'custom_subject') {
      customSubjectWrapperEl.classList.remove('hidden');
      deleteCustomSubjectRowEl.classList.add('hidden');
    } else {
      customSubjectWrapperEl.classList.add('hidden');
      const isSavedCustom = prefs.customSubjects.some((s) => s.id === subjectSelectEl.value);
      deleteCustomSubjectRowEl.classList.toggle('hidden', !isSavedCustom);
    }
  }

  function populateSelects() {
    const lang = prefs.uiLang;
    const dict = I18N[lang];
    const prevGrade = classGradeEl.value || 'g3';
    const prevStudent = studentTargetEl.value || 'all';
    const prevSubject = subjectSelectEl.value || 'math';

    const allGrades = getAllGrades();
    classGradeEl.textContent = '';
    allGrades.forEach((g) => {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = lang === 'km' ? g.km : (g.en || g.km);
      classGradeEl.appendChild(opt);
    });
    const customGradeOpt = document.createElement('option');
    customGradeOpt.value = 'custom_grade';
    customGradeOpt.textContent = dict.customGradeOption;
    classGradeEl.appendChild(customGradeOpt);
    classGradeEl.value = (prevGrade === 'custom_grade' || allGrades.some((g) => g.id === prevGrade)) ? prevGrade : 'g3';

    studentTargetEl.textContent = '';
    STUDENTS.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = lang === 'km' ? s.km : s.en;
      studentTargetEl.appendChild(opt);
    });
    studentTargetEl.value = STUDENTS.some((s) => s.id === prevStudent) ? prevStudent : 'all';

    const allSubjects = getAllSubjects();
    subjectSelectEl.textContent = '';
    allSubjects.forEach((sub) => {
      const opt = document.createElement('option');
      opt.value = sub.id;
      opt.textContent = `${sub.icon || '📘'} ${lang === 'km' ? sub.km : (sub.en || sub.km)}`;
      subjectSelectEl.appendChild(opt);
    });
    const customSubOpt = document.createElement('option');
    customSubOpt.value = 'custom_subject';
    customSubOpt.textContent = dict.customSubjectOption;
    subjectSelectEl.appendChild(customSubOpt);
    subjectSelectEl.value = (prevSubject === 'custom_subject' || allSubjects.some((s) => s.id === prevSubject)) ? prevSubject : 'math';

    syncCustomFieldVisibility();
  }

  function renderTemplateChips() {
    const dict = I18N[prefs.uiLang];
    templateChipsContainer.textContent = '';
    dict.templates.forEach((tpl) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'text-xs bg-slate-100 hover:bg-[#0088cc]/10 hover:text-[#0088cc] text-slate-600 px-2.5 py-1 rounded-lg border border-slate-200 transition cursor-pointer';
      btn.textContent = tpl.label;
      btn.addEventListener('click', () => {
        const current = dailyReportEl.value.trim();
        dailyReportEl.value = current ? `${current}\n• ${tpl.text}` : `• ${tpl.text}`;
        updateLivePreview();
        showToast(dict.toastTemplate, 'info');
      });
      templateChipsContainer.appendChild(btn);
    });
  }

  function collectStructuredPayload() {
    const msgLang = msgOutputLangEl.value;
    const reportDate = reportDateEl.value;
    const formattedDate = getFormattedDate(reportDate);
    const teacherName = teacherNameEl.value.trim() || (msgLang === 'en' ? 'Not specified' : 'មិនបានបញ្ជាក់');

    const allGrades = getAllGrades();
    const allSubjects = getAllSubjects();

    const isCustomGrade = classGradeEl.value === 'custom_grade';
    const rawCustomGrade = customGradeInputEl.value.trim();
    const gradeObj = isCustomGrade
      ? { km: rawCustomGrade || 'មិនបានបញ្ជាក់', en: rawCustomGrade || 'Not specified', isCustom: true }
      : (allGrades.find((g) => g.id === classGradeEl.value) || allGrades[0]);

    const studentObj = STUDENTS.find((s) => s.id === studentTargetEl.value) || STUDENTS[0];
    const customStudent = customStudentInputEl.value.trim();
    const studentKm = studentObj.id === 'custom'
      ? `សិស្ស៖ ${customStudent || 'មិនបានបញ្ជាក់'}`
      : studentObj.plainKm;
    const studentEn = studentObj.id === 'custom'
      ? `Student: ${customStudent || 'Not specified'}`
      : studentObj.plainEn;

    const isCustomSubject = subjectSelectEl.value === 'custom_subject';
    const rawCustomSubject = customSubjectInputEl.value.trim();
    const subjectObj = isCustomSubject
      ? { km: rawCustomSubject || 'មិនបានបញ្ជាក់', en: rawCustomSubject || 'Not specified', isCustom: true }
      : (allSubjects.find((sub) => sub.id === subjectSelectEl.value) || allSubjects[0]);

    const selected = getSelectedGroups();
    const targetGroupIds = selected.filter((g) => !g.isLocal).map((g) => g.id);
    const customTargets = selected.filter((g) => g.isLocal).map((g) => ({ name: g.name, chatId: g.chatId }));

    return {
      reportDate,
      formattedDate,
      teacherName,
      gradeKm: gradeObj.km,
      gradeEn: gradeObj.en || gradeObj.km,
      isCustomGrade: Boolean(gradeObj.isCustom),
      studentKm,
      studentEn,
      subjectKm: subjectObj.km,
      subjectEn: subjectObj.en || subjectObj.km,
      isCustomSubject: Boolean(subjectObj.isCustom),
      msgLang,
      dailyReport: dailyReportEl.value.trim() || '-',
      homework: homeworkEl.value.trim() || '-',
      forceDemo: Boolean(forceDemoCheckboxEl.checked),
      targetGroupIds,
      customTargets
    };
  }

  // 100% XSS-safe DOM renderer for Telegram formatted messages
  function renderStructuredTelegramMessage(container, data) {
    container.textContent = '';

    const appendText = (txt) => container.appendChild(document.createTextNode(txt));
    const appendStyled = (tag, txt) => {
      const el = document.createElement(tag);
      el.textContent = txt;
      container.appendChild(el);
    };

    const gradeBilingual = (data.isCustomGrade || data.gradeKm === data.gradeEn)
      ? data.gradeKm
      : `${data.gradeKm} (${data.gradeEn})`;
    const subjectBilingual = (data.isCustomSubject || data.subjectKm === data.subjectEn)
      ? data.subjectKm
      : `${data.subjectKm} (${data.subjectEn})`;

    const formattedDate = data.formattedDate || getFormattedDate(data.reportDate);

    if (data.msgLang === 'km') {
      appendText('📚 ');
      appendStyled('b', 'របាយការណ៍ប្រចាំថ្ងៃ និងលំហាត់');
      appendText('\n━━━━━━━━━━━━━━━━━━\n📅 ');
      appendStyled('b', 'កាលបរិច្ឆេទឈប់ទទួល៖');
      appendText(` ${formattedDate}\n🏫 `);
      appendStyled('b', 'ថ្នាក់៖');
      appendText(` ${data.gradeKm}\n👨‍🏫 `);
      appendStyled('b', 'គ្រូបង្រៀន៖');
      appendText(` ${data.teacherName}\n🎯 `);
      appendStyled('b', 'ជូនចំពោះ៖');
      appendText(` ${data.studentKm}\n📖 `);
      appendStyled('b', 'មុខវិជ្ជា៖');
      appendText(' ');
      appendStyled('u', data.subjectKm);
      appendText('\n\n📝 ');
      appendStyled('b', 'របាយការណ៍ប្រចាំថ្ងៃ៖');
      appendText(`\n${data.dailyReport}\n\n✏️ `);
      appendStyled('b', 'លំហាត់សម្រាប់អាណាព្យាបាលជួយតាមដាន និងអនុវត្ត៖');
      appendText(`\n${data.homework}\n━━━━━━━━━━━━━━━━━━\n`);
      appendStyled('i', 'សូមអរគុណចំពោះកិច្ចសហការរបស់មាតាបិតា និងអាណាព្យាបាល!');
    } else if (data.msgLang === 'en') {
      appendText('📚 ');
      appendStyled('b', 'DAILY SCHOOL REPORT & HOMEWORK');
      appendText('\n━━━━━━━━━━━━━━━━━━\n📅 ');
      appendStyled('b', 'Date Line :');
      appendText(` ${formattedDate}\n🏫 `);
      appendStyled('b', 'Class:');
      appendText(` ${data.gradeEn}\n👨‍🏫 `);
      appendStyled('b', 'Teacher:');
      appendText(` ${data.teacherName}\n🎯 `);
      appendStyled('b', 'To:');
      appendText(` ${data.studentEn}\n📖 `);
      appendStyled('b', 'Subject:');
      appendText(' ');
      appendStyled('u', data.subjectEn);
      appendText('\n\n📝 ');
      appendStyled('b', 'Daily Report:');
      appendText(`\n${data.dailyReport}\n\n✏️ `);
      appendStyled('b', 'Homework / Practice Exercises:');
      appendText(`\n${data.homework}\n━━━━━━━━━━━━━━━━━━\n`);
      appendStyled('i', 'Thank you for your kind cooperation, Parents & Guardians!');
    } else {
      appendText('📚 ');
      appendStyled('b', 'របាយការណ៍ប្រចាំថ្ងៃ និងលំហាត់ | DAILY REPORT & HOMEWORK');
      appendText('\n━━━━━━━━━━━━━━━━━━\n📅 ');
      appendStyled('b', 'កាលបរិច្ឆេទឈប់ទទួល / Date Line:');
      appendText(` ${formattedDate}\n🏫 `);
      appendStyled('b', 'ថ្នាក់ / Class:');
      appendText(` ${gradeBilingual}\n👨‍🏫 `);
      appendStyled('b', 'គ្រូបង្រៀន / Teacher:');
      appendText(` ${data.teacherName}\n🎯 `);
      appendStyled('b', 'ជូនចំពោះ / To:');
      appendText(` ${data.studentKm} | ${data.studentEn}\n📖 `);
      appendStyled('b', 'មុខវិជ្ជា / Subject:');
      appendText(' ');
      appendStyled('u', subjectBilingual);
      appendText('\n\n📝 ');
      appendStyled('b', 'របាយការណ៍ប្រចាំថ្ងៃ / Daily Report:');
      appendText(`\n${data.dailyReport}\n\n✏️ `);
      appendStyled('b', 'លំហាត់សម្រាប់អនុវត្ត / Homework Assignment:');
      appendText(`\n${data.homework}\n━━━━━━━━━━━━━━━━━━\n`);
      appendStyled('i', 'សូមអរគុណចំពោះកិច្ចសហការ! / Thank you for your cooperation!');
    }

    return container.textContent || '';
  }

  function updateLivePreview() {
    const payload = collectStructuredPayload();
    const plainText = renderStructuredTelegramMessage(livePreviewBodyEl, payload);
    const dict = I18N[prefs.uiLang];
    livePreviewTimeEl.textContent = getFormattedTime();
    charCountEl.textContent = `${plainText.length} ${dict.charUnit}`;
  }

  function renderHistory() {
    sentMessagesListEl.textContent = '';
    prefs.history.forEach((item) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'self-end ml-auto max-w-[92%] bg-white rounded-2xl rounded-br-sm px-4 py-3 shadow-sm border border-sky-200 animate-pop-in';

      const header = document.createElement('div');
      header.className = 'flex items-center justify-between gap-2 mb-1.5 border-b border-slate-100 pb-1 flex-wrap';
      const botLabel = document.createElement('span');
      botLabel.className = 'text-xs font-bold text-[#0088cc]';
      botLabel.textContent = 'School Report Bot';
      const badge = document.createElement('span');
      const countText = item.groupNames && item.groupNames.length > 0
        ? ` (${item.groupNames.join(', ')})`
        : '';
      if (item.mode === 'live') {
        badge.className = 'text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full';
        badge.textContent = `✓ Sent${countText}`;
      } else {
        badge.className = 'text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full';
        badge.textContent = `Demo${countText}`;
      }
      header.appendChild(botLabel);
      header.appendChild(badge);

      const body = document.createElement('div');
      body.className = 'text-xs sm:text-sm text-slate-800 whitespace-pre-line leading-relaxed';
      renderStructuredTelegramMessage(body, item.payload);

      const footer = document.createElement('div');
      footer.className = 'flex items-center justify-end gap-1 mt-2 text-[11px] text-[#0088cc]';
      const timeSpan = document.createElement('span');
      timeSpan.textContent = String(item.time || '');
      footer.appendChild(timeSpan);

      const checks = document.createElement('span');
      checks.textContent = '✓✓';
      checks.className = 'font-bold tracking-tighter';
      footer.appendChild(checks);

      wrapper.appendChild(header);
      wrapper.appendChild(body);
      wrapper.appendChild(footer);
      sentMessagesListEl.appendChild(wrapper);
    });
  }

  function updateModeUI() {
    const dict = I18N[prefs.uiLang];
    const effectiveLive = serverState.isLiveMode && !forceDemoCheckboxEl.checked;
    const selCount = getSelectedGroups().length;

    forceDemoWrapperEl.classList.toggle('hidden', !serverState.isLiveMode);

    if (serverState.isLiveMode) {
      modeBadgeEl.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0';
      modeBadgeDotEl.className = 'w-1.5 h-1.5 rounded-full bg-emerald-500';
      modeBadgeTextEl.textContent = dict.modeLive;
    } else {
      modeBadgeEl.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 shrink-0';
      modeBadgeDotEl.className = 'w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse';
      modeBadgeTextEl.textContent = dict.modeDemo;
    }

    if (!submitBtnEl.disabled) {
      if (selCount > 1) {
        submitBtnTextEl.textContent = effectiveLive ? dict.submitLiveMulti(selCount) : dict.submitDemoMulti(selCount);
      } else {
        submitBtnTextEl.textContent = effectiveLive ? dict.submitLive : dict.submitDemo;
      }
    }
  }

  function applyInterfaceLanguage() {
    const lang = prefs.uiLang;
    const dict = I18N[lang];
    document.documentElement.lang = lang;
    document.title = dict.pageTitle;

    if (lang === 'km') {
      langKmBtn.className = 'p-1 rounded-lg transition cursor-pointer bg-white ring-2 ring-[#0088cc]';
      langEnBtn.className = 'p-1 rounded-lg transition cursor-pointer opacity-50 hover:opacity-100';
    } else {
      langEnBtn.className = 'p-1 rounded-lg transition cursor-pointer bg-white ring-2 ring-[#0088cc]';
      langKmBtn.className = 'p-1 rounded-lg transition cursor-pointer opacity-50 hover:opacity-100';
    }

    setTextIfExists('uiHeaderTitle', dict.headerTitle);
    setTextIfExists('uiAdminBtnLabel', dict.adminBtn);
    setTextIfExists('uiChangePwBtnLabel', dict.changePwBtn);
    setTextIfExists('uiLogoutBtnLabel', dict.logoutBtn);

    if (currentUser) {
      uiUserRoleBadgeEl.textContent = currentUser.role === 'admin' ? dict.roleAdmin : dict.roleTeacher;
    }

    // Admin panel labels (safe no-op for Teachers)
    setTextIfExists('uiAdminPanelTitle', dict.adminPanelTitle);
    setTextIfExists('uiAdminPanelSubtitle', dict.adminPanelSubtitle);
    if (tabBtnTelegram) tabBtnTelegram.textContent = dict.tabTelegram;
    if (tabBtnUsers) tabBtnUsers.textContent = dict.tabUsers;
    if (tabBtnLogs) tabBtnLogs.textContent = dict.tabLogs;
    setTextIfExists('uiTgTokenStatusLbl', dict.tgTokenStatusLbl);
    setTextIfExists('uiTgChatStatusLbl', dict.tgChatStatusLbl);
    setTextIfExists('uiTgTokenSecurityHint', dict.tgTokenSecurityHint);
    setTextIfExists('uiTgChatSecurityHint', dict.tgChatSecurityHint);
    setTextIfExists('uiLiveToggleTitle', dict.liveToggleTitle);
    setTextIfExists('uiLiveToggleDesc', dict.liveToggleDesc);
    setTextIfExists('uiTestConnLabel', dict.testConnLabel);
    setTextIfExists('uiTestPingLabel', dict.testPingLabel);
    setTextIfExists('closeAdminBtn', dict.closeAdminBtn);
    setTextIfExists('uiReadOnlyStorageText', dict.readOnlyStorageText);
    setTextIfExists('uiAddUserTitle', dict.addUserTitle);
    const newUsernameEl = document.getElementById('newUsernameInput');
    const newDisplayEl = document.getElementById('newDisplayNameInput');
    const newPwAdminEl = document.getElementById('newUserPasswordInput');
    if (newUsernameEl) newUsernameEl.placeholder = dict.phNewUsername;
    if (newDisplayEl) newDisplayEl.placeholder = dict.phNewDisplayName;
    if (newPwAdminEl) newPwAdminEl.placeholder = dict.phNewUserPassword;
    setTextIfExists('optRoleTeacher', dict.optRoleTeacher);
    setTextIfExists('optRoleAdmin', dict.optRoleAdmin);
    setTextIfExists('createUserSubmitBtn', dict.createUserBtn);
    setTextIfExists('uiPasswordPolicyHint', dict.passwordPolicyHint);
    setTextIfExists('thUser', dict.thUser);
    setTextIfExists('thRole', dict.thRole);
    setTextIfExists('thStatus', dict.thStatus);
    setTextIfExists('thLastLogin', dict.thLastLogin);
    setTextIfExists('thActions', dict.thActions);
    setTextIfExists('uiAuditSubtitle', dict.auditSubtitle);
    setTextIfExists('refreshLogsBtn', dict.refreshLogs);

    // Modals (Change Own Password & Admin Reset Password)
    setTextIfExists('uiChangePwModalTitle', dict.changePwModalTitle);
    setTextIfExists('lblCurrentPw', dict.lblCurrentPw);
    setTextIfExists('lblNewPw', dict.lblNewPw);
    setTextIfExists('lblConfirmPw', dict.lblConfirmPw);
    setTextIfExists('cancelChangePwBtn', dict.cancelBtn);
    setTextIfExists('saveChangePwBtn', dict.savePwBtn);
    setTextIfExists('uiResetPwModalTitle', dict.resetPwModalTitle);
    setTextIfExists('lblResetPwInput', dict.lblNewPw);
    setTextIfExists('cancelResetPwBtn', dict.cancelBtn);
    setTextIfExists('confirmResetPwBtn', dict.confirmResetPwBtn);

    // Message output language options
    setTextIfExists('optMsgKm', dict.optMsgKm);
    setTextIfExists('optMsgEn', dict.optMsgEn);
    setTextIfExists('optMsgBoth', dict.optMsgBoth);

    // Multi-group labels
    setTextIfExists('lblTargetGroups', dict.lblTargetGroups);
    toggleAddGroupBtnEl.textContent = dict.addGroupBtn;
    newGroupNameInputEl.placeholder = dict.phGroupName;
    newGroupChatIdInputEl.placeholder = dict.phGroupChatId;
    setTextIfExists('uiSharedGroupLabel', dict.sharedGroupLabel);
    cancelAddGroupBtnEl.textContent = dict.cancelBtn;
    saveNewGroupBtnEl.textContent = dict.saveGroupBtn;
    setTextIfExists('uiAddGroupHint', dict.addGroupHint);

    // Report form labels
    setTextIfExists('uiFormTitle', dict.formTitle);
    setTextIfExists('uiFormSubtitle', dict.formSubtitle);
    setTextIfExists('fillSampleBtn', dict.fillSample);
    setTextIfExists('lblReportDate', dict.lblReportDate);
    setTextIfExists('lblTeacherName', dict.lblTeacherName);
    teacherNameEl.placeholder = dict.phTeacherName;
    setTextIfExists('lblClassGrade', dict.lblClassGrade);
    customGradeInputEl.placeholder = dict.phCustomGrade;
    saveCustomGradeBtnEl.textContent = dict.saveToListBtn;
    deleteCustomGradeBtnEl.textContent = dict.deleteGradeBtn;
    setTextIfExists('lblStudentTarget', dict.lblStudentTarget);
    customStudentInputEl.placeholder = dict.phCustomStudent;
    setTextIfExists('lblSubject', dict.lblSubject);
    customSubjectInputEl.placeholder = dict.phCustomSubject;
    saveCustomSubjectBtnEl.textContent = dict.saveToListBtn;
    deleteCustomSubjectBtnEl.textContent = dict.deleteSubjectBtn;
    setTextIfExists('lblMsgOutputLang', dict.lblMsgOutputLang);
    setTextIfExists('lblDailyReport', dict.lblDailyReport);
    dailyReportEl.placeholder = dict.phDailyReport;
    setTextIfExists('lblHomework', dict.lblHomework);
    homeworkEl.placeholder = dict.phHomework;
    setTextIfExists('uiForceDemoLabel', dict.forceDemoLabel);
    setTextIfExists('uiCopyBtnLabel', dict.copyBtn);

    setTextIfExists('uiGroupAvatar', dict.groupAvatar);
    setTextIfExists('uiGroupMembers', dict.groupMembers);
    setTextIfExists('clearHistoryBtn', dict.clearHistory);
    setTextIfExists('uiChatDatePill', dict.chatDatePill);
    setTextIfExists('uiWelcomeBotMsg', dict.welcomeBotMsg);
    setTextIfExists('uiSystemTag', dict.systemTag);
    setTextIfExists('uiDraftLabel', dict.draftLabel);
    setTextIfExists('uiDraftBadge', dict.draftBadge);
    setTextIfExists('uiFooterNote', dict.footerNote);

    populateSelects();
    renderTemplateChips();
    renderTargetGroups();
    updateLivePreview();
    syncThemeButton();
    if (adminOverview && adminPanelEl) renderAdminOverview();
  }

  function syncThemeButton() {
    if (!themeToggleBtn || !window.SchoolTheme) return;
    const isDark = window.SchoolTheme.get() === 'dark';
    if (themeIconSun) themeIconSun.classList.toggle('hidden', !isDark);
    if (themeIconMoon) themeIconMoon.classList.toggle('hidden', isDark);
    themeToggleBtn.title = isDark
      ? (prefs.uiLang === 'km' ? 'ប្តូរទៅផ្ទៃភ្លឺ (Light Mode)' : 'Switch to Light Mode')
      : (prefs.uiLang === 'km' ? 'ប្តូរទៅផ្ទៃងងឹត (Dark Mode)' : 'Switch to Dark Mode');
  }

  if (themeToggleBtn && window.SchoolTheme) {
    themeToggleBtn.addEventListener('click', () => {
      window.SchoolTheme.toggle();
      syncThemeButton();
    });
  }

  // ==================== ADMIN PANEL (ADMIN ONLY) ====================
  function setAdminTab(tab) {
    if (!tabBtnTelegram || !tabBtnUsers || !tabBtnLogs) return;
    const activeCls = 'px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer bg-white text-[#0088cc] shadow-2xs';
    const inactiveCls = 'px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer text-slate-600 hover:text-slate-900';

    tabBtnTelegram.className = tab === 'telegram' ? activeCls : inactiveCls;
    tabBtnUsers.className = tab === 'users' ? activeCls : inactiveCls;
    tabBtnLogs.className = tab === 'logs' ? activeCls : inactiveCls;

    tabPaneTelegram.classList.toggle('hidden', tab !== 'telegram');
    tabPaneUsers.classList.toggle('hidden', tab !== 'users');
    tabPaneLogs.classList.toggle('hidden', tab !== 'logs');
  }

  function renderAdminOverview() {
    if (!adminOverview || !adminPanelEl) return;
    const dict = I18N[prefs.uiLang];
    const tg = adminOverview.telegram;

    tgTokenBadgeEl.textContent = tg.tokenConfigured ? dict.statusConfigured : dict.statusMissing;
    tgTokenBadgeEl.className = tg.tokenConfigured
      ? 'px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800'
      : 'px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700';
    tgTokenHintEl.textContent = tg.tokenHint || '—';

    tgChatBadgeEl.textContent = tg.chatIdConfigured ? dict.statusConfigured : dict.statusMissing;
    tgChatBadgeEl.className = tg.chatIdConfigured
      ? 'px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800'
      : 'px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700';
    tgChatHintEl.textContent = tg.chatIdHint || '—';

    serverState = adminOverview.serverMode;
    liveModeToggleEl.checked = Boolean(serverState.isLiveMode);
    updateModeUI();

    const writable = Boolean(adminOverview.storage && adminOverview.storage.writable);
    readOnlyStorageBannerEl.classList.toggle('hidden', writable);
    createUserFormEl.classList.toggle('hidden', !writable);

    usersTableBodyEl.textContent = '';
    (adminOverview.users || []).forEach((u) => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50';

      const tdUser = document.createElement('td');
      tdUser.className = 'px-3 py-2.5';
      const nameDiv = document.createElement('div');
      nameDiv.className = 'font-bold text-slate-800';
      nameDiv.textContent = u.displayName;
      const unameDiv = document.createElement('div');
      unameDiv.className = 'text-[11px] font-mono text-slate-500';
      unameDiv.textContent = '@' + u.username;
      tdUser.appendChild(nameDiv);
      tdUser.appendChild(unameDiv);

      const tdRole = document.createElement('td');
      tdRole.className = 'px-3 py-2.5';
      const roleSpan = document.createElement('span');
      roleSpan.className = u.role === 'admin'
        ? 'px-2 py-0.5 rounded-md font-bold text-[11px] bg-slate-900 text-white'
        : 'px-2 py-0.5 rounded-md font-bold text-[11px] bg-sky-100 text-sky-800';
      roleSpan.textContent = u.role === 'admin' ? dict.roleAdmin : dict.roleTeacher;
      tdRole.appendChild(roleSpan);

      const tdStatus = document.createElement('td');
      tdStatus.className = 'px-3 py-2.5';
      const stSpan = document.createElement('span');
      stSpan.className = u.active
        ? 'px-2 py-0.5 rounded-full font-bold text-[11px] bg-emerald-100 text-emerald-800'
        : 'px-2 py-0.5 rounded-full font-bold text-[11px] bg-rose-100 text-rose-700';
      stSpan.textContent = u.active ? dict.activeBadge : dict.disabledBadge;
      tdStatus.appendChild(stSpan);

      const tdLogin = document.createElement('td');
      tdLogin.className = 'px-3 py-2.5 text-slate-500 font-mono text-[11px]';
      tdLogin.textContent = u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—';

      const tdAct = document.createElement('td');
      tdAct.className = 'px-3 py-2.5 text-right whitespace-nowrap space-x-1.5';

      if (writable) {
        const isSelf = currentUser && u.id === currentUser.id;
        if (!isSelf) {
          const toggleBtn = document.createElement('button');
          toggleBtn.type = 'button';
          toggleBtn.className = 'px-2 py-1 rounded-lg text-[11px] font-semibold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer';
          toggleBtn.textContent = u.active ? dict.btnDisable : dict.btnEnable;
          toggleBtn.addEventListener('click', () => handleToggleUserActive(u));
          tdAct.appendChild(toggleBtn);
        }

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'px-2 py-1 rounded-lg text-[11px] font-semibold border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0088cc] cursor-pointer';
        resetBtn.textContent = dict.btnResetPw;
        resetBtn.addEventListener('click', () => openResetUserPwModal(u));
        tdAct.appendChild(resetBtn);

        if (!isSelf) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'px-2 py-1 rounded-lg text-[11px] font-semibold border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer';
          delBtn.textContent = dict.btnDelete;
          delBtn.addEventListener('click', () => handleDeleteUser(u));
          tdAct.appendChild(delBtn);
        }
      } else {
        const roSpan = document.createElement('span');
        roSpan.className = 'text-slate-400 text-[11px]';
        roSpan.textContent = 'Read-only';
        tdAct.appendChild(roSpan);
      }

      tr.appendChild(tdUser);
      tr.appendChild(tdRole);
      tr.appendChild(tdStatus);
      tr.appendChild(tdLogin);
      tr.appendChild(tdAct);
      usersTableBodyEl.appendChild(tr);
    });

    renderAuditLogs(adminOverview.auditLogs || []);
  }

  function renderAuditLogs(logs) {
    if (!auditLogsContainerEl) return;
    auditLogsContainerEl.textContent = '';
    if (!logs.length) {
      const empty = document.createElement('div');
      empty.className = 'p-4 text-center text-slate-400';
      empty.textContent = I18N[prefs.uiLang].auditEmpty;
      auditLogsContainerEl.appendChild(empty);
      return;
    }

    logs.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'px-3 py-2 bg-white flex flex-wrap items-center justify-between gap-2';

      const left = document.createElement('div');
      left.className = 'flex items-center gap-2 flex-wrap';

      const badge = document.createElement('span');
      badge.className = entry.ok
        ? 'px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-emerald-100 text-emerald-800'
        : 'px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-rose-100 text-rose-700';
      badge.textContent = entry.event;

      const actor = document.createElement('span');
      actor.className = 'font-bold text-slate-800';
      actor.textContent = entry.actor;

      left.appendChild(badge);
      left.appendChild(actor);

      if (entry.meta && Object.keys(entry.meta).length > 0) {
        const metaSpan = document.createElement('span');
        metaSpan.className = 'text-slate-500 font-mono text-[11px]';
        metaSpan.textContent = Object.entries(entry.meta)
          .map(([k, v]) => `${k}=${v}`)
          .join(' • ');
        left.appendChild(metaSpan);
      }

      const right = document.createElement('div');
      right.className = 'text-[11px] text-slate-400 font-mono';
      right.textContent = `${new Date(entry.ts).toLocaleString()} (${entry.ip || 'local'})`;

      row.appendChild(left);
      row.appendChild(right);
      auditLogsContainerEl.appendChild(row);
    });
  }

  async function loadAdminOverview() {
    if (!currentUser || currentUser.role !== 'admin' || !adminPanelEl) return;
    const res = await apiFetch('/api/admin/overview');
    if (res.ok) {
      adminOverview = res.data;
      renderAdminOverview();
    }
  }

  async function handleToggleUserActive(u) {
    const res = await apiFetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !u.active })
    });
    if (res.ok) {
      showToast(I18N[prefs.uiLang].toastUserUpdated, 'success');
      await loadAdminOverview();
    } else {
      showToast(pickErrorMessage(res.data, 'Update failed'), 'error');
    }
  }

  async function handleDeleteUser(u) {
    if (!window.confirm(`${I18N[prefs.uiLang].confirmDeleteUser}\n(@${u.username})`)) return;
    const res = await apiFetch(`/api/admin/users/${encodeURIComponent(u.id)}`, { method: 'DELETE' });
    if (res.ok) {
      showToast(I18N[prefs.uiLang].toastUserDeleted, 'info');
      await loadAdminOverview();
    } else {
      showToast(pickErrorMessage(res.data, 'Delete failed'), 'error');
    }
  }

  function openResetUserPwModal(u) {
    if (!resetUserPwModalEl) return;
    document.getElementById('resetPwUserId').value = u.id;
    document.getElementById('resetPwTargetLabel').textContent = `${u.displayName} (@${u.username})`;
    document.getElementById('resetPwInput').value = '';
    resetPwErrorBoxEl.classList.add('hidden');
    resetUserPwModalEl.classList.remove('hidden');
    document.getElementById('resetPwInput').focus();
  }

  // ==================== EVENT LISTENERS ====================
  langKmBtn.addEventListener('click', () => {
    if (prefs.uiLang === 'km') return;
    prefs.uiLang = 'km';
    if (prefs.msgLang !== 'both') {
      prefs.msgLang = 'km';
      msgOutputLangEl.value = 'km';
    }
    savePrefs();
    applyInterfaceLanguage();
    showToast(I18N.km.toastLangChanged, 'info');
  });

  langEnBtn.addEventListener('click', () => {
    if (prefs.uiLang === 'en') return;
    prefs.uiLang = 'en';
    if (prefs.msgLang !== 'both') {
      prefs.msgLang = 'en';
      msgOutputLangEl.value = 'en';
    }
    savePrefs();
    applyInterfaceLanguage();
    showToast(I18N.en.toastLangChanged, 'info');
  });

  msgOutputLangEl.addEventListener('change', () => {
    prefs.msgLang = msgOutputLangEl.value;
    savePrefs();
    updateLivePreview();
  });

  // Multi-Group UI Events
  toggleAddGroupBtnEl.addEventListener('click', () => {
    const isHidden = addGroupBoxEl.classList.contains('hidden');
    addGroupBoxEl.classList.toggle('hidden', !isHidden);
    if (isHidden) newGroupNameInputEl.focus();
  });

  cancelAddGroupBtnEl.addEventListener('click', () => {
    addGroupBoxEl.classList.add('hidden');
  });

  saveNewGroupBtnEl.addEventListener('click', handleSaveNewGroup);

  // Prevent pressing Enter in inline add-group / custom inputs from submitting the whole report form
  [newGroupNameInputEl, newGroupChatIdInputEl].forEach((el) => {
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSaveNewGroup();
      }
    });
  });

  customGradeInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveCustomGradeBtnEl.click();
    }
  });

  customSubjectInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveCustomSubjectBtnEl.click();
    }
  });

  selectAllGroupsBtnEl.addEventListener('click', () => {
    const all = getAllVisibleGroups();
    if (prefs.selectedGroupIds.length === all.length) {
      prefs.selectedGroupIds = all.length > 0 ? [all[0].id] : [];
    } else {
      prefs.selectedGroupIds = all.map((g) => g.id);
    }
    savePrefs();
    renderTargetGroups();
  });

  [reportDateEl, teacherNameEl, classGradeEl, customGradeInputEl, studentTargetEl, customStudentInputEl, subjectSelectEl, customSubjectInputEl, dailyReportEl, homeworkEl].forEach((el) => {
    el.addEventListener('input', updateLivePreview);
    el.addEventListener('change', updateLivePreview);
  });

  forceDemoCheckboxEl.addEventListener('change', updateModeUI);

  classGradeEl.addEventListener('change', () => {
    syncCustomFieldVisibility();
    if (classGradeEl.value === 'custom_grade') customGradeInputEl.focus();
    updateLivePreview();
  });

  subjectSelectEl.addEventListener('change', () => {
    syncCustomFieldVisibility();
    if (subjectSelectEl.value === 'custom_subject') customSubjectInputEl.focus();
    updateLivePreview();
  });

  saveCustomGradeBtnEl.addEventListener('click', () => {
    const dict = I18N[prefs.uiLang];
    const val = customGradeInputEl.value.trim();
    if (!val) {
      showToast(dict.toastEnterNameFirst, 'error');
      customGradeInputEl.focus();
      return;
    }
    const newId = 'cg_' + Date.now();
    prefs.customGrades.push({ id: newId, km: val, en: val, isCustom: true });
    savePrefs();
    populateSelects();
    classGradeEl.value = newId;
    customGradeInputEl.value = '';
    syncCustomFieldVisibility();
    updateLivePreview();
    showToast(dict.toastGradeSaved, 'success');
  });

  deleteCustomGradeBtnEl.addEventListener('click', () => {
    const currentId = classGradeEl.value;
    prefs.customGrades = prefs.customGrades.filter((g) => g.id !== currentId);
    savePrefs();
    classGradeEl.value = 'g3';
    populateSelects();
    updateLivePreview();
    showToast(I18N[prefs.uiLang].toastItemDeleted, 'info');
  });

  saveCustomSubjectBtnEl.addEventListener('click', () => {
    const dict = I18N[prefs.uiLang];
    const val = customSubjectInputEl.value.trim();
    if (!val) {
      showToast(dict.toastEnterNameFirst, 'error');
      customSubjectInputEl.focus();
      return;
    }
    const newId = 'cs_' + Date.now();
    prefs.customSubjects.push({ id: newId, icon: '📘', km: val, en: val, isCustom: true });
    savePrefs();
    populateSelects();
    subjectSelectEl.value = newId;
    customSubjectInputEl.value = '';
    syncCustomFieldVisibility();
    updateLivePreview();
    showToast(dict.toastSubjectSaved, 'success');
  });

  deleteCustomSubjectBtnEl.addEventListener('click', () => {
    const currentId = subjectSelectEl.value;
    prefs.customSubjects = prefs.customSubjects.filter((s) => s.id !== currentId);
    savePrefs();
    subjectSelectEl.value = 'math';
    populateSelects();
    updateLivePreview();
    showToast(I18N[prefs.uiLang].toastItemDeleted, 'info');
  });

  studentTargetEl.addEventListener('change', () => {
    if (studentTargetEl.value === 'custom') {
      customStudentInputEl.classList.remove('hidden');
      customStudentInputEl.focus();
    } else {
      customStudentInputEl.classList.add('hidden');
    }
    updateLivePreview();
  });

  document.getElementById('fillSampleBtn').addEventListener('click', () => {
    const lang = prefs.uiLang;
    const samplesKm = [
      {
        teacher: (currentUser && currentUser.displayName) || 'លោកគ្រូ សុខ ពិសិដ្ឋ',
        grade: 'g4',
        target: 'all',
        subject: 'math',
        report: 'ថ្ងៃនេះសិស្សានុសិស្សយល់មេរៀនប្រភាគបានយ៉ាងច្បាស់ និងចូលរួមធ្វើលំហាត់លើក្តារខៀនយ៉ាងសកម្ម។',
        hw: '១. ធ្វើលំហាត់ទី ១ និងទី ២ ទំព័រទី ៤៥ ក្នុងសៀវភៅពុម្ពគណិតវិទ្យា។\n២. រំលឹកមេលេខគុណមេ ៦ និងមេ ៧ នៅផ្ទះ។'
      },
      {
        teacher: (currentUser && currentUser.displayName) || 'អ្នកគ្រូ លី សុភា',
        grade: 'g2',
        target: 's1',
        subject: 'english',
        report: 'ប្អូន សុខ វិសាល មានភាពក្លាហានក្នុងការបញ្ចេញសំឡេងពាក្យថ្មីៗ និងចូលរួមលេងល្បែងសិក្សាបានយ៉ាងល្អ។',
        hw: '១. អានពាក្យអំពីផ្លែឈើ (Apple, Banana, Mango, Orange) ឱ្យបាន ៥ ដង។\n២. គូររូបផ្លែឈើដែលចូលចិត្ត និងសរសេរឈ្មោះជាភាសាអង់គ្លេស។'
      }
    ];

    const samplesEn = [
      {
        teacher: (currentUser && currentUser.displayName) || 'Mr. Sok Piseth',
        grade: 'g4',
        target: 'all',
        subject: 'math',
        report: 'Today students learned about Fractions and actively solved practice problems on the whiteboard.',
        hw: '1. Complete Exercises 1 and 2 on page 45 of the Mathematics textbook.\n2. Review multiplication tables 6 and 7 at home.'
      },
      {
        teacher: (currentUser && currentUser.displayName) || 'Ms. Ly Sophea',
        grade: 'g2',
        target: 's1',
        subject: 'english',
        report: 'Sok Visal showed great confidence pronouncing new vocabulary words and participated enthusiastically.',
        hw: '1. Practice reading fruit vocabulary (Apple, Banana, Mango, Orange) 5 times.\n2. Draw your favorite fruit and label its name in English.'
      }
    ];

    const pool = lang === 'en' ? samplesEn : samplesKm;
    const pick = pool[Math.floor(Math.random() * pool.length)];

    teacherNameEl.value = pick.teacher;
    classGradeEl.value = pick.grade;
    studentTargetEl.value = pick.target;
    customStudentInputEl.classList.add('hidden');
    subjectSelectEl.value = pick.subject;
    syncCustomFieldVisibility();
    dailyReportEl.value = pick.report;
    homeworkEl.value = pick.hw;

    updateLivePreview();
    showToast(I18N[lang].toastSample, 'info');
  });

  document.getElementById('copyMsgBtn').addEventListener('click', async () => {
    const dict = I18N[prefs.uiLang];
    const plainText = livePreviewBodyEl.textContent || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(plainText);
        showToast(dict.toastCopied, 'success');
        return;
      }
      const ta = document.createElement('textarea');
      ta.value = plainText;
      ta.className = 'sr-only';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(dict.toastCopied, 'success');
    } catch {
      showToast('Copy failed', 'error');
    }
  });

  document.getElementById('clearHistoryBtn').addEventListener('click', () => {
    prefs.history = [];
    savePrefs();
    renderHistory();
    showToast(I18N[prefs.uiLang].toastCleared, 'info');
  });

  // Bind Admin Events ONLY when Admin DOM exists (stripped server-side for Teachers)
  if (toggleAdminBtnEl && adminPanelEl) {
    const setAdminPanelOpen = (open) => {
      adminPanelEl.classList.toggle('hidden', !open);
      toggleAdminBtnEl.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (adminChevronEl) adminChevronEl.classList.toggle('rotate-180', open);
      if (open) loadAdminOverview();
    };

    toggleAdminBtnEl.addEventListener('click', () => {
      setAdminPanelOpen(adminPanelEl.classList.contains('hidden'));
    });

    const closeAdminBtn = document.getElementById('closeAdminBtn');
    if (closeAdminBtn) closeAdminBtn.addEventListener('click', () => setAdminPanelOpen(false));

    if (tabBtnTelegram) tabBtnTelegram.addEventListener('click', () => setAdminTab('telegram'));
    if (tabBtnUsers) tabBtnUsers.addEventListener('click', () => setAdminTab('users'));
    if (tabBtnLogs) {
      tabBtnLogs.addEventListener('click', () => {
        setAdminTab('logs');
        loadAdminOverview();
      });
    }

    const refreshLogsBtn = document.getElementById('refreshLogsBtn');
    if (refreshLogsBtn) refreshLogsBtn.addEventListener('click', () => loadAdminOverview());

    if (liveModeToggleEl) {
      liveModeToggleEl.addEventListener('change', async () => {
        const wantLive = liveModeToggleEl.checked;
        const res = await apiFetch('/api/admin/telegram/mode', {
          method: 'POST',
          body: JSON.stringify({ isLiveMode: wantLive })
        });

        if (res.ok) {
          serverState = res.data.serverMode;
          updateModeUI();
          showToast(
            serverState.isLiveMode
              ? (prefs.uiLang === 'en' ? 'Server switched to Live Telegram Mode!' : 'បានបើក Server Live Mode! គ្រូអាចផ្ញើសារចូល Telegram Group ពិត។')
              : (prefs.uiLang === 'en' ? 'Server switched to Demo Mode.' : 'បានប្តូរទៅ Demo Mode សម្រាប់ការសាកល្បង។'),
            'success'
          );
          await loadAdminOverview();
        } else {
          liveModeToggleEl.checked = Boolean(serverState.isLiveMode);
          testResultBoxEl.className = 'text-xs p-3 rounded-xl border bg-rose-50 border-rose-200 text-rose-700 font-medium';
          testResultBoxEl.textContent = pickErrorMessage(res.data, 'Failed to switch mode.');
          testResultBoxEl.classList.remove('hidden');
        }
      });
    }

    if (testConnectionBtnEl) {
      testConnectionBtnEl.addEventListener('click', async () => {
        const isEn = prefs.uiLang === 'en';
        testConnectionBtnEl.disabled = true;
        testResultBoxEl.className = 'text-xs p-3 rounded-xl border bg-slate-100 border-slate-200 text-slate-700 font-medium';
        testResultBoxEl.textContent = isEn ? '⏳ Checking server connection to Telegram...' : '⏳ កំពុងពិនិត្យការតភ្ជាប់ពី Server ទៅ Telegram...';
        testResultBoxEl.classList.remove('hidden');

        try {
          const res = await apiFetch('/api/admin/telegram/test', {
            method: 'POST',
            body: JSON.stringify({
              sendPing: Boolean(testSendPingCheckboxEl && testSendPingCheckboxEl.checked),
              lang: prefs.uiLang
            })
          });

          if (res.ok) {
            const bot = res.data.bot || {};
            let msg = isEn
              ? `✅ Bot Connected (Server): @${bot.username} (${bot.firstName})`
              : `✅ តភ្ជាប់ Bot ពី Server ជោគជ័យ៖ @${bot.username} (${bot.firstName})`;
            if (res.data.pingSent) {
              msg += isEn
                ? `\n✅ Test ping delivered to Group (${res.data.chatTitle || 'Configured Group'})!`
                : `\n✅ បានផ្ញើសារតេស្តចូលគ្រុប "${res.data.chatTitle || 'Group'}" ជោគជ័យ!`;
            } else if (res.data.pingError) {
              msg += isEn
                ? `\n⚠️ Bot valid, but failed to send ping (${res.data.pingError})`
                : `\n⚠️ Bot ត្រឹមត្រូវ ប៉ុន្តែផ្ញើសារតេស្តមិនបាន (${res.data.pingError})`;
            }
            testResultBoxEl.className = 'text-xs p-3 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-800 whitespace-pre-line font-medium';
            testResultBoxEl.textContent = msg;
          } else {
            testResultBoxEl.className = 'text-xs p-3 rounded-xl border bg-rose-50 border-rose-200 text-rose-700 font-medium';
            testResultBoxEl.textContent = `❌ ${pickErrorMessage(res.data, 'Connection test failed')}`;
          }
        } catch (err) {
          testResultBoxEl.className = 'text-xs p-3 rounded-xl border bg-rose-50 border-rose-200 text-rose-700 font-medium';
          testResultBoxEl.textContent = `❌ ${err.message}`;
        } finally {
          testConnectionBtnEl.disabled = false;
        }
      });
    }

    if (createUserFormEl) {
      createUserFormEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('newUsernameInput').value.trim();
        const displayName = document.getElementById('newDisplayNameInput').value.trim();
        const role = document.getElementById('newRoleSelect').value;
        const password = document.getElementById('newUserPasswordInput').value;

        const btn = document.getElementById('createUserSubmitBtn');
        btn.disabled = true;
        try {
          const res = await apiFetch('/api/admin/users', {
            method: 'POST',
            body: JSON.stringify({ username, displayName, role, password })
          });
          if (res.ok) {
            createUserFormEl.reset();
            showToast(I18N[prefs.uiLang].toastUserCreated, 'success');
            await loadAdminOverview();
          } else {
            showToast(pickErrorMessage(res.data, 'Failed to create account'), 'error');
          }
        } finally {
          btn.disabled = false;
        }
      });
    }
  }

  if (resetUserPwModalEl && resetUserPwFormEl) {
    const closeResetModal = () => resetUserPwModalEl.classList.add('hidden');
    const closeResetBtn = document.getElementById('closeResetPwBtn');
    const cancelResetBtn = document.getElementById('cancelResetPwBtn');
    if (closeResetBtn) closeResetBtn.addEventListener('click', closeResetModal);
    if (cancelResetBtn) cancelResetBtn.addEventListener('click', closeResetModal);

    resetUserPwFormEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      resetPwErrorBoxEl.classList.add('hidden');
      const userId = document.getElementById('resetPwUserId').value;
      const password = document.getElementById('resetPwInput').value;

      const res = await apiFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ password })
      });
      if (res.ok) {
        closeResetModal();
        showToast(I18N[prefs.uiLang].toastPwChanged, 'success');
        await loadAdminOverview();
      } else {
        resetPwErrorBoxEl.textContent = pickErrorMessage(res.data, 'Password reset failed');
        resetPwErrorBoxEl.classList.remove('hidden');
      }
    });
  }

  // Clean Profile Dropdown Toggle + Click-Outside / Escape Close
  function setUserMenuOpen(open) {
    if (!userMenuDropdownEl || !userMenuBtnEl) return;
    userMenuDropdownEl.classList.toggle('hidden', !open);
    userMenuBtnEl.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  if (userMenuBtnEl && userMenuDropdownEl) {
    userMenuBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      setUserMenuOpen(userMenuDropdownEl.classList.contains('hidden'));
    });

    document.addEventListener('click', (e) => {
      if (userMenuWrapperEl && !userMenuWrapperEl.contains(e.target)) {
        setUserMenuOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setUserMenuOpen(false);
    });
  }

  // Change Own Password Modal
  const closeChangePwModal = () => changePwModalEl.classList.add('hidden');
  openChangePwBtnEl.addEventListener('click', () => {
    setUserMenuOpen(false);
    changePwFormEl.reset();
    changePwErrorBoxEl.classList.add('hidden');
    changePwModalEl.classList.remove('hidden');
    document.getElementById('currentPwInput').focus();
  });
  document.getElementById('closeChangePwBtn').addEventListener('click', closeChangePwModal);
  document.getElementById('cancelChangePwBtn').addEventListener('click', closeChangePwModal);

  changePwFormEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    changePwErrorBoxEl.classList.add('hidden');
    const currentPassword = document.getElementById('currentPwInput').value;
    const newPassword = document.getElementById('newPwInput').value;
    const confirmPassword = document.getElementById('confirmPwInput').value;

    if (newPassword !== confirmPassword) {
      changePwErrorBoxEl.textContent = I18N[prefs.uiLang].pwMismatch;
      changePwErrorBoxEl.classList.remove('hidden');
      return;
    }

    const res = await apiFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    });

    if (res.ok) {
      closeChangePwModal();
      showToast(I18N[prefs.uiLang].toastPwChanged, 'success');
    } else {
      changePwErrorBoxEl.textContent = pickErrorMessage(res.data, 'Failed to change password');
      changePwErrorBoxEl.classList.remove('hidden');
    }
  });

  // Logout (Wipes DOM, purges sessionStorage, syncs across ALL open tabs, and prevents Back/Forward restore)
  async function performSecureLogout(reason = '') {
    document.body.classList.add('auth-pending');
    try {
      await apiFetch('/api/auth/logout', { method: 'POST', body: '{}' });
    } catch {
      // Proceed to wipe & redirect even on network hiccup
    }
    try {
      localStorage.setItem(LOGOUT_EVENT_KEY, String(Date.now()));
    } catch {
      // Ignore
    }
    const target = reason === 'idle' ? '/login?reason=idle' : '/login';
    wipeSensitiveUiAndRedirect(target);
  }

  logoutBtnEl.addEventListener('click', () => {
    performSecureLogout();
  });

  // Live Session Re-Verification (blocks BFCache Back/Forward & tab-switch stale views!)
  let sessionCheckInFlight = false;
  async function verifySessionStillValid(hideDuringCheck = false) {
    if (sessionCheckInFlight) return;
    sessionCheckInFlight = true;
    if (hideDuringCheck) document.body.classList.add('auth-pending');
    try {
      let currentTabUid = '';
      try { currentTabUid = sessionStorage.getItem(TAB_AUTH_KEY) || ''; } catch {}
      if (!currentTabUid) {
        wipeSensitiveUiAndRedirect('/login');
        return;
      }
      const res = await fetch('/api/auth/me', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (
        !res.ok ||
        !data.authenticated ||
        !data.user ||
        data.user.id !== currentTabUid ||
        (currentUser && data.user.id !== currentUser.id)
      ) {
        wipeSensitiveUiAndRedirect('/login');
        return;
      }
      document.body.classList.remove('auth-pending');
    } catch {
      wipeSensitiveUiAndRedirect('/login');
    } finally {
      sessionCheckInFlight = false;
    }
  }

  // Catch Chrome/Edge/Safari Back-Forward Cache (bfcache) restoration immediately
  window.addEventListener('pageshow', (event) => {
    let isBackForward = Boolean(event.persisted);
    try {
      const navEntries = performance.getEntriesByType('navigation');
      if (navEntries && navEntries[0] && navEntries[0].type === 'back_forward') {
        isBackForward = true;
      }
    } catch {
      // Ignore
    }
    if (isBackForward) {
      verifySessionStillValid(true);
    }
  });

  // Re-verify session whenever user returns to this tab (catches Admin disable or logout in another window)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentUser) {
      verifySessionStillValid(false);
    }
  });

  // Multi-Tab Instant Logout Sync: logging out in Tab 1 immediately locks Tab 2, Tab 3, ...
  window.addEventListener('storage', (e) => {
    if (e.key === LOGOUT_EVENT_KEY) {
      wipeSensitiveUiAndRedirect('/login');
    }
  });

  // Idle Auto-Logout Timer (30 min inactivity -> automatic sign-out on shared school computers)
  let idleTimer = null;
  let lastActivityAt = Date.now();
  function resetIdleTimer() {
    const now = Date.now();
    if (idleTimer && now - lastActivityAt < 10000) return; // Throttle timer resets to 10s
    lastActivityAt = now;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      performSecureLogout('idle');
    }, IDLE_TIMEOUT_MS);
  }
  ['click', 'keydown', 'mousemove', 'touchstart', 'scroll'].forEach((evt) => {
    window.addEventListener(evt, resetIdleTimer, { passive: true });
  });

  // Submit Report to Selected Telegram Group(s)
  reportFormEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const dict = I18N[prefs.uiLang];

    const selected = getSelectedGroups();
    if (selected.length === 0) {
      showToast(dict.toastSelectGroupFirst, 'error');
      return;
    }

    if (classGradeEl.value === 'custom_grade' && !customGradeInputEl.value.trim()) {
      showToast(dict.toastEnterNameFirst, 'error');
      customGradeInputEl.focus();
      return;
    }
    if (subjectSelectEl.value === 'custom_subject' && !customSubjectInputEl.value.trim()) {
      showToast(dict.toastEnterNameFirst, 'error');
      customSubjectInputEl.focus();
      return;
    }

    const payload = collectStructuredPayload();
    submitBtnEl.disabled = true;
    submitBtnTextEl.textContent = dict.submitting;

    try {
      const res = await apiFetch('/api/reports/send', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const mode = res.data.mode === 'live' ? 'live' : 'demo';
        const results = Array.isArray(res.data.results) ? res.data.results : [];
        const deliveredNames = results.filter((r) => r.ok).map((r) => r.name);

        prefs.history.push({
          mode,
          time: getFormattedTime(),
          groupNames: deliveredNames.length ? deliveredNames : selected.map((g) => g.name),
          payload: res.data.data || payload
        });
        savePrefs();
        renderHistory();
        chatFeedEl.scrollTop = chatFeedEl.scrollHeight;

        if (mode === 'demo') {
          showToast(dict.toastDemoSent(res.data.total || selected.length), 'success');
        } else if (res.data.failed > 0) {
          const failedDetails = results
            .filter((r) => !r.ok)
            .map((r) => `${r.name}: ${r.error || 'failed'}`)
            .join(' | ');
          showToast(`${dict.toastPartialFail(res.data.succeeded, res.data.total)}${failedDetails ? ` — ${failedDetails}` : ''}`, 'info');
        } else {
          showToast(dict.toastLiveSent(res.data.succeeded || selected.length, res.data.total || selected.length), 'success');
        }
      } else {
        showToast(`❌ ${pickErrorMessage(res.data, 'Send failed')}`, 'error');
      }
    } catch (err) {
      if (err && err.message !== 'Session expired') {
        showToast(`❌ ${err.message || 'Network error'}`, 'error');
      }
    } finally {
      submitBtnEl.disabled = false;
      updateModeUI();
    }
  });

  // ==================== BOOTSTRAP ====================
  async function init() {
    initTodayDate();

    try {
      const res = await apiFetch('/api/auth/me');
      if (!res.ok || !res.data.authenticated || !res.data.user || res.data.user.id !== tabAuthUid) {
        wipeSensitiveUiAndRedirect('/login');
        return;
      }

      currentUser = res.data.user;
      serverState = res.data.serverMode || { isLiveMode: false, readyForLive: false };
      storageWritable = Boolean(res.data.storageWritable);

      // Load per-user preferences AFTER knowing currentUser.id (strict user isolation!)
      loadPrefs();

      uiUserDisplayNameEl.textContent = currentUser.displayName;
      if (uiMenuUserNameEl) uiMenuUserNameEl.textContent = currentUser.displayName;
      if (uiUserAvatarEl) {
        const ch = (currentUser.displayName || currentUser.username || 'U').trim().charAt(0).toUpperCase();
        uiUserAvatarEl.textContent = ch || 'U';
      }
      if (!teacherNameEl.value.trim()) {
        teacherNameEl.value = currentUser.displayName;
      }

      // Defense-in-depth: remove any Admin DOM if somehow present for non-admin
      if (currentUser.role !== 'admin') {
        if (toggleAdminBtnEl) toggleAdminBtnEl.remove();
        if (adminPanelEl) adminPanelEl.remove();
        if (resetUserPwModalEl) resetUserPwModalEl.remove();
      }

      if (!storageWritable) {
        openChangePwBtnEl.classList.add('hidden');
      }

      await loadGroups();
      applyInterfaceLanguage();
      renderHistory();

      // Reveal dashboard ONLY after server session verification succeeded
      document.body.classList.remove('auth-pending');
      resetIdleTimer();
    } catch {
      wipeSensitiveUiAndRedirect('/login');
    }
  }

  init();
})();
