export interface LegalSection {
  title: string;
  content: string;
}

export interface LegalListSection {
  title: string;
  intro?: string;
  items: string[];
}

export interface TranslationSchema {
  common: {
    appName: string;
    tagline: string;
    languageLabel: string;
    languageToggleShort: string;
    switchToPtBr: string;
    switchToEnUs: string;
    themeDark: string;
    themeLight: string;
    switchToLightTheme: string;
    switchToDarkTheme: string;
    timeFormatLabel: string;
    switchTo12hFormat: string;
    switchTo24hFormat: string;
    save: string;
    saving: string;
    cancel: string;
    confirm: string;
    clear: string;
    clearTimers: string;
    edit: string;
    delete: string;
    back: string;
    close: string;
    loading: string;
    processing: string;
    logout: string;
    signIn: string;
    createAccount: string;
    openTimeTracking: string;
    or: string;
    dismissNotification: string;
    closeModal: string;
  };
  nav: {
    primaryLabel: string;
    mobileLabel: string;
    timeTracking: string;
    workSchedule: string;
    reports: string;
    openMenu: string;
    closeMenu: string;
  };
  landing: {
    nav: {
      howItWorks: string;
      features: string;
      login: string;
      createAccount: string;
      openTimeTracking: string;
    };
    hero: {
      badge: string;
      title: string;
      subtitle: string;
      primaryCta: string;
      secondaryCta: string;
      authenticatedCta: string;
      highlights: string[];
    };
    mockups: {
      sectionTitle: string;
      sectionSubtitle: string;
      timeline: {
        title: string;
        description: string;
        workdayLabel: string;
        expectedFinishLabel: string;
        expectedFinishValue: string;
        startLabel: string;
        lunchLabel: string;
        returnLabel: string;
        endLabel: string;
        pendingValue: string;
      };
      summary: {
        title: string;
        description: string;
        timeOffTitle: string;
        timeOffBadge: string;
        timeOffReason: string;
        daySummaryTitle: string;
        morningLabel: string;
        lunchLabel: string;
        afternoonLabel: string;
        timeOffLabel: string;
        workedLabel: string;
        extraLabel: string;
        owedLabel: string;
        monthlyBalanceTitle: string;
        monthlyDays: string;
      };
      schedule: {
        title: string;
        description: string;
        workdayLabel: string;
        workdayValue: string;
        minLunchLabel: string;
        minLunchValue: string;
        toleranceLabel: string;
        toleranceValue: string;
        workingDaysLabel: string;
      };
    };
    howItWorks: {
      sectionTitle: string;
      sectionSubtitle: string;
      steps: {
        title: string;
        description: string;
      }[];
      scenarioTitle: string;
      scenarioDescription: string;
    };
    benefits: {
      sectionTitle: string;
      sectionSubtitle: string;
      items: {
        title: string;
        description: string;
      }[];
    };
    cta: {
      title: string;
      subtitle: string;
      primaryCta: string;
      secondaryCta: string;
      authenticatedCta: string;
    };
    footer: {
      madeBy: string;
      companyName: string;
      companyUrl: string;
      contactEmail: string;
      privacyPolicy: string;
      termsOfUse: string;
      rights: string;
    };
  };
  auth: {
    login: {
      title: string;
      subtitle: string;
      emailLabel: string;
      emailPlaceholder: string;
      passwordLabel: string;
      passwordPlaceholder: string;
      forgotPasswordLink: string;
      submitButton: string;
      submittingMessage: string;
      noAccount: string;
      createAccountLink: string;
      successMessage: string;
      errorTitle: string;
    };
    register: {
      title: string;
      subtitle: string;
      nameLabel: string;
      namePlaceholder: string;
      emailLabel: string;
      emailPlaceholder: string;
      passwordLabel: string;
      passwordPlaceholder: string;
      confirmPasswordLabel: string;
      confirmPasswordPlaceholder: string;
      termsAgreement: string;
      termsOfUseLink: string;
      privacyPolicyLink: string;
      termsRequiredError: string;
      submitButton: string;
      submittingMessage: string;
      alreadyHaveAccount: string;
      signInLink: string;
      successMessage: string;
      errorTitle: string;
    };
    forgotPassword: {
      title: string;
      subtitle: string;
      emailLabel: string;
      emailPlaceholder: string;
      submitButton: string;
      submittingMessage: string;
      backToLogin: string;
      sentTitle: string;
      sentDescription: string;
      errorTitle: string;
    };
    resetPassword: {
      title: string;
      subtitle: string;
      validatingMessage: string;
      invalidTokenTitle: string;
      invalidTokenDescription: string;
      requestNewLinkButton: string;
      passwordLabel: string;
      passwordPlaceholder: string;
      confirmPasswordLabel: string;
      confirmPasswordPlaceholder: string;
      submitButton: string;
      submittingMessage: string;
      successMessage: string;
      errorTitle: string;
      backToLogin: string;
    };
    passwordRules: {
      title: string;
      minLength: string;
      hasLetter: string;
      hasNumber: string;
      hasSpecialChar: string;
    };
    passwordInput: {
      showPassword: string;
      hidePassword: string;
    };
    validation: {
      nameRequired: string;
      nameTooShort: string;
      nameTooLong: string;
      emailRequired: string;
      emailInvalid: string;
      emailTooLong: string;
      passwordRequired: string;
      passwordTooShort: string;
      passwordTooLong: string;
      passwordWeak: string;
      confirmPasswordRequired: string;
      confirmPasswordMismatch: string;
    };
    session: {
      loadingUser: string;
      loggedOut: string;
      logoutError: string;
    };
  };
  privacy: {
    title: string;
    lastUpdated: string;
    backToHome: string;
    commitment: LegalSection;
    section1: LegalSection;
    section2: LegalListSection;
    section3: LegalListSection;
    section4: LegalListSection;
    section5: LegalSection;
    section6: LegalSection;
    section7: LegalListSection;
    section8: LegalSection;
    section9: LegalSection;
    section10: LegalSection;
  };
  terms: {
    title: string;
    lastUpdated: string;
    backToHome: string;
    intro: string;
    section1: LegalSection;
    section2: {
      title: string;
      items: string[];
      contactPrompt: string;
    };
    section3: LegalSection;
    section4: LegalListSection;
    section5: {
      title: string;
      content: string;
      privacyLinkLabel: string;
    };
    section6: LegalSection;
    section7: LegalSection;
    section8: LegalSection;
    section9: LegalSection;
    section10: {
      title: string;
      content: string;
    };
  };
  dashboard: {
    headingToday: string;
    headingHistory: string;
    selectDateLabel: string;
    lockLabel: string;
    unlockLabel: string;
    lockAriaLabel: string;
    unlockAriaLabel: string;
    expectedFinishLabel: string;
    loadingMessage: string;
    loadErrorTitle: string;
    loadErrorFallback: string;
    steps: {
      start: string;
      lunch: string;
      return: string;
      end: string;
    };
    card: {
      recordNowAria: string;
      editManuallyAria: string;
      clearAria: string;
    };
    stepModal: {
      setTitle: string;
      editTitle: string;
      inputLabel: string;
      requiredError: string;
      saveErrorFallback: string;
    };
    clearDialog: {
      title: string;
      message: string;
      timeOffEntriesLabel: string;
      andConnector: string;
    };
    notifications: {
      invalidSequenceTitle: string;
      timeEntrySaved: string;
      timeEntrySaveErrorTitle: string;
      timeEntryCleared: string;
      timeEntryClearErrorTitle: string;
      workdayNotStartedTitle: string;
      workdayNotStartedMessage: string;
      timeOffStartedTitle: string;
      timeOffStartedMessage: string;
      timeOffSaved: string;
      timeOffSaveErrorTitle: string;
      timeOffUpdated: string;
      timeOffUpdateErrorTitle: string;
      timeOffRemoved: string;
      timeOffRemoveErrorTitle: string;
      genericRetry: string;
    };
    timeOff: {
      title: string;
      startButton: string;
      stopButton: string;
      manualButton: string;
      startTimeLabel: string;
      endTimeLabel: string;
      durationLabel: string;
      durationAriaLabel: string;
      reasonLabel: string;
      reasonPlaceholder: string;
      saveButton: string;
      activeSince: string;
      noneRecorded: string;
      oneEntry: string;
      manyEntries: string;
      editModalTitle: string;
      editAriaLabel: string;
      removeAriaLabel: string;
      editTitle: string;
      removeTitle: string;
      reasonMaxLengthError: string;
      saveErrorFallback: string;
      updateErrorFallback: string;
    };
    summary: {
      title: string;
      morning: string;
      lunch: string;
      afternoon: string;
      timeOff: string;
      worked: string;
      extra: string;
      owed: string;
      oneDay: string;
      manyDays: string;
    };
    validation: {
      invalidTime: string;
      startBeforeLunch: string;
      startBeforeReturn: string;
      startBeforeEnd: string;
      lunchBeforeReturn: string;
      minLunchDuration: string;
      lunchBeforeEnd: string;
      returnBeforeEnd: string;
      timeOffStartRequired: string;
      timeOffEndRequired: string;
      timeOffInvalidRangeFormat: string;
      timeOffStartBeforeEnd: string;
      timeOffNeedWorkStart: string;
      timeOffAfterWorkStart: string;
      timeOffBeforeWorkEnd: string;
      timeOffOverlapLunch: string;
      timeOffBeforeLunch: string;
      timeOffOverlapExisting: string;
    };
  };
  schedule: {
    title: string;
    subtitle: string;
    loadingMessage: string;
    loadErrorTitle: string;
    loadErrorFallback: string;
    displayPreferences: {
      title: string;
      description: string;
      timeFormatLabel: string;
      timeFormatHelper: string;
      timeFormat24h: string;
      timeFormat12h: string;
      themeLabel: string;
      themeHelper: string;
      themeDark: string;
      themeLight: string;
    };
    configuration: {
      title: string;
      description: string;
      timezoneLabel: string;
      timezoneHelper: string;
      workingDaysLabel: string;
      weekdays: {
        sun: string;
        mon: string;
        tue: string;
        wed: string;
        thu: string;
        fri: string;
        sat: string;
      };
      expectedStartLabel: string;
      expectedLunchStartLabel: string;
      expectedLunchEndLabel: string;
      expectedEndLabel: string;
      expectedDailyMinutesLabel: string;
      expectedDailyMinutesHelper: string;
      minLunchMinutesLabel: string;
      minLunchMinutesHelper: string;
      minOvertimeMinutesLabel: string;
      minOvertimeMinutesHelper: string;
      minOwedMinutesLabel: string;
      minOwedMinutesHelper: string;
      saveButton: string;
    };
    validation: {
      workingDaysRequiredTitle: string;
      workingDaysRequiredMessage: string;
      invalidDailyMinutesTitle: string;
      invalidDailyMinutesMessage: string;
      invalidMinLunchTitle: string;
      invalidMinLunchMessage: string;
      invalidMinOvertimeTitle: string;
      invalidMinOvertimeMessage: string;
      invalidMinOwedTitle: string;
      invalidMinOwedMessage: string;
    };
    notifications: {
      saved: string;
      saveErrorTitle: string;
      saveErrorFallback: string;
    };
  };
  reports: {
    title: string;
    subtitle: string;
    summaryTitle: string;
    summaryDescription: string;
    placeholderBody: string;
  };
  profile: {
    title: string;
    subtitle: string;
    openProfileAria: string;
    nameSection: {
      title: string;
      description: string;
      nameLabel: string;
      namePlaceholder: string;
      emailLabel: string;
      saveButton: string;
      savingMessage: string;
      successMessage: string;
      errorTitle: string;
    };
    passwordSection: {
      title: string;
      description: string;
      passwordLabel: string;
      passwordPlaceholder: string;
      confirmPasswordLabel: string;
      confirmPasswordPlaceholder: string;
      saveButton: string;
      savingMessage: string;
      successMessage: string;
      errorTitle: string;
    };
    deleteSection: {
      title: string;
      description: string;
      openModalButton: string;
      modalTitle: string;
      modalWarning: string;
      confirmWord: string;
      confirmPrompt: string;
      confirmPlaceholder: string;
      confirmMismatchError: string;
      confirmButton: string;
      deletingMessage: string;
      successMessage: string;
      errorTitle: string;
    };
  };
  notFound: {
    title: string;
    description: string;
    backToTracking: string;
    backToHome: string;
  };
  errors: {
    UNAUTHORIZED: string;
    AUTH_INVALID_CREDENTIALS: string;
    AUTH_EMAIL_IN_USE: string;
    AUTH_EMAIL_INVALID: string;
    AUTH_NAME_INVALID: string;
    AUTH_LOCALE_INVALID: string;
    AUTH_TERMS_REQUIRED: string;
    AUTH_RESET_TOKEN_INVALID: string;
    AUTH_RESET_TOKEN_EXPIRED: string;
    AUTH_PASSWORD_REQUIRED: string;
    AUTH_PASSWORD_MISMATCH: string;
    AUTH_PASSWORD_WEAK: string;
    AUTH_DELETE_CONFIRMATION_INVALID: string;
    RATE_LIMIT_EXCEEDED: string;
    SESSION_NOT_FOUND: string;
    SESSION_INVALID_DATE: string;
    SESSION_INVALID_DATE_FORMAT: string;
    SESSION_INVALID_MONTH: string;
    SESSION_INVALID_MONTH_FORMAT: string;
    SESSION_INVALID_EVENT_KEY: string;
    SESSION_INVALID_TIMESTAMP: string;
    SESSION_REQUIRED_TIMESTAMP: string;
    SESSION_START_BEFORE_LUNCH: string;
    SESSION_START_BEFORE_RETURN: string;
    SESSION_START_BEFORE_END: string;
    SESSION_LUNCH_BEFORE_RETURN: string;
    SESSION_LUNCH_MIN_DURATION: string;
    SESSION_LUNCH_BEFORE_END: string;
    SESSION_RETURN_BEFORE_END: string;
    TIME_OFF_NOT_FOUND: string;
    TIME_OFF_WORK_START_REQUIRED: string;
    TIME_OFF_START_BEFORE_END: string;
    TIME_OFF_AFTER_WORK_START: string;
    TIME_OFF_BEFORE_WORK_END: string;
    TIME_OFF_OVERLAPS_LUNCH: string;
    TIME_OFF_MORNING_BEFORE_LUNCH: string;
    TIME_OFF_OVERLAPS_EXISTING: string;
    TIME_OFF_REASON_TOO_LONG: string;
    SCHEDULE_INVALID_TIMEZONE: string;
    SCHEDULE_INVALID_TYPE: string;
    SCHEDULE_WORKING_DAYS_REQUIRED: string;
    SCHEDULE_WORKING_DAYS_INVALID: string;
    SCHEDULE_INVALID_START_TIME: string;
    SCHEDULE_INVALID_END_TIME: string;
    SCHEDULE_START_BEFORE_END: string;
    SCHEDULE_INVALID_DAILY_MINUTES: string;
    SCHEDULE_INVALID_MIN_LUNCH: string;
    SCHEDULE_INVALID_MIN_OVERTIME: string;
    SCHEDULE_INVALID_MIN_OWED: string;
    SCHEDULE_LUNCH_START_REQUIRED: string;
    SCHEDULE_LUNCH_END_REQUIRED: string;
    SCHEDULE_LUNCH_AFTER_START: string;
    SCHEDULE_LUNCH_START_BEFORE_END: string;
    SCHEDULE_LUNCH_MIN_DURATION: string;
    SCHEDULE_LUNCH_BEFORE_WORK_END: string;
    VALIDATION_ERROR: string;
    NOT_FOUND: string;
    CONFLICT: string;
    ROUTE_NOT_FOUND: string;
    INTERNAL_SERVER_ERROR: string;
    NETWORK_ERROR: string;
  };
}
