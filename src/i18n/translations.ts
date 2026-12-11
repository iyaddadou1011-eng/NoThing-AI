import type { Language } from '../shared/types';

export interface Translations {
  brandTagline: string;
  navChat: string;
  navImages: string;
  navTools: string;
  navSettings: string;
  newChat: string;
  searchHistory: string;
  pinnedChats: string;
  recentChats: string;
  noChatsYet: string;
  signInGoogle: string;
  signOut: string;
  guestMode: string;
  heroTitle: string;
  heroSubtitle: string;
  composerPlaceholder: string;
  webSearch: string;
  webSearchAuto: string;
  webSearchOn: string;
  webSearchOff: string;
  attachFiles: string;
  send: string;
  stop: string;
  thinkingLabel: string;
  thinkingProcess: string;
  thinkingToggleLabel: string;
  streamingLabel: string;
  copy: string;
  copied: string;
  regenerate: string;
  edit: string;
  saveAndResend: string;
  cancel: string;
  deleteMessage: string;
  deleteConversation: string;
  pinConversation: string;
  sourcesTitle: string;
  verifiedSource: string;
  unverifiedSource: string;
  openSource: string;
  modelConnected: string;
  modelRequiresKey: string;
  configureKey: string;
  // Image studio
  imageStudioTitle: string;
  imageStudioSubtitle: string;
  imagePromptPlaceholder: string;
  imageStyleLabel: string;
  imageRatioLabel: string;
  imageQualityLabel: string;
  imageCountLabel: string;
  imageModelLabel: string;
  referenceImageLabel: string;
  uploadReferenceImage: string;
  clearReference: string;
  generateImageBtn: string;
  generatingImages: string;
  enhancePromptBtn: string;
  enhancingPrompt: string;
  vectorBuiltInNotice: string;
  galleryTitle: string;
  galleryEmpty: string;
  downloadImage: string;
  reusePrompt: string;
  sendToChat: string;
  deleteImage: string;
  imageKeyNotice: string;
  // Tools
  toolsTitle: string;
  toolsSubtitle: string;
  launchTool: string;
  activeToolLabel: string;
  exitTool: string;
  // Settings & Vault
  settingsTitle: string;
  settingsSubtitle: string;
  tabGeneral: string;
  tabApiKeys: string;
  tabAccount: string;
  languageLabel: string;
  themeLabel: string;
  themeLight: string;
  themeDark: string;
  themeSystem: string;
  defaultModelLabel: string;
  defaultSearchLabel: string;
  saveHistoryLabel: string;
  clearAllChats: string;
  vaultTitle: string;
  vaultSubtitle: string;
  apiKeyPlaceholder: string;
  testKeyBtn: string;
  saveKeyBtn: string;
  removeKeyBtn: string;
  connectedServer: string;
  connectedVault: string;
  notConnected: string;
  profileTitle: string;
  deleteAccountBtn: string;
  deleteAccountConfirm: string;
  confirmAction: string;
  suggestions: { title: string; prompt: string }[];
}

export const TRANSLATIONS: Record<Language, Translations> = {
  ar: {
    brandTagline: 'منصة ذكاء اصطناعي متعددة النماذج',
    navChat: 'المحادثة',
    navImages: 'استوديو الصور',
    navTools: 'الأدوات الذكية',
    navSettings: 'الإعدادات',
    newChat: 'محادثة جديدة',
    searchHistory: 'ابحث في المحادثات...',
    pinnedChats: 'المحادثات المثبتة',
    recentChats: 'السجل الأخير',
    noChatsYet: 'لا توجد محادثات محفوظة بعد.',
    signInGoogle: 'تسجيل الدخول بـ Google',
    signOut: 'تسجيل الخروج',
    guestMode: 'وضع الجلسة المحلية',
    heroTitle: 'بماذا يمكنني مساعدتك اليوم؟',
    heroSubtitle: 'تحدّث مع عدة نماذج ذكاء اصطناعي، ابحث في الويب مع مصادر موثقة، وحلّل المستندات والصور في مساحة واحدة.',
    composerPlaceholder: 'اكتب سؤالك، الصق كوداً، أو أرفق ملفاً للتحليل...',
    webSearch: 'بحث الويب',
    webSearchAuto: 'تلقائي',
    webSearchOn: 'مُفعّل',
    webSearchOff: 'مُعطّل',
    attachFiles: 'إرفاق ملفات أو صور',
    send: 'إرسال',
    stop: 'إيقاف',
    thinkingLabel: 'جارٍ التفكير وصياغة الإجابة...',
    thinkingProcess: 'مسار التفكير التحليلي',
    thinkingToggleLabel: 'التفكير العميق',
    streamingLabel: 'جارٍ التوليد...',
    copy: 'نسخ',
    copied: 'تم النسخ',
    regenerate: 'إعادة التوليد',
    edit: 'تعديل',
    saveAndResend: 'حفظ وإعادة الإرسال',
    cancel: 'إلغاء',
    deleteMessage: 'حذف الرسالة',
    deleteConversation: 'حذف المحادثة',
    pinConversation: 'تثبيت',
    sourcesTitle: 'المصادر المستخلصة من الويب',
    verifiedSource: 'مصدر موثق',
    unverifiedSource: 'نتيجة ويب',
    openSource: 'فتح المصدر',
    modelConnected: 'متصل',
    modelRequiresKey: 'يتطلب مفتاح API',
    configureKey: 'إعداد المفتاح',
    imageStudioTitle: 'استوديو إنشاء الصور',
    imageStudioSubtitle: 'حوّل الأوصاف النصية العربية والإنجليزية إلى أعمال بصرية بدقة عالية أو رسوم فيكتور فورية.',
    imagePromptPlaceholder: 'صف الصورة بتفصيل دقيق: الإضاءة، التكوين، الألوان، والمزاج العام...',
    imageStyleLabel: 'النمط الفني',
    imageRatioLabel: 'الأبعاد',
    imageQualityLabel: 'الجودة',
    imageCountLabel: 'عدد الصور',
    imageModelLabel: 'نموذج التوليد',
    referenceImageLabel: 'صورة مرجعية (اختياري)',
    uploadReferenceImage: 'رفع صورة مرجعية',
    clearReference: 'إزالة الصورة',
    generateImageBtn: 'إنشاء الصورة',
    generatingImages: 'جارٍ إنشاء الصورة...',
    enhancePromptBtn: 'تحسين الوصف بالذكاء الاصطناعي',
    enhancingPrompt: 'جارٍ تحسين الوصف...',
    vectorBuiltInNotice: 'نموذج NoThing Vector Art متاح مجاناً ومباشرة بدون مفتاح خارجي. يمكنك أيضاً استخدام FLUX.1 (Hugging Face) أو OpenAI لصور الواقعية.',
    galleryTitle: 'معرض الصور المحفوظة',
    galleryEmpty: 'لم تقم بإنشاء أي صور بعد. ستظهر صورك المحفوظة هنا فور توليدها.',
    downloadImage: 'تنزيل',
    reusePrompt: 'إعادة الاستخدام والتعديل',
    sendToChat: 'مناقشة في المحادثة',
    deleteImage: 'حذف',
    imageKeyNotice: 'يتطلب هذا النموذج ربط مفتاح API في الإعدادات -> مفاتيح API، أو اختر NoThing Vector Art المتاح مباشرة.',
    toolsTitle: 'مجموعة الأدوات الاحترافية',
    toolsSubtitle: 'اختر أداة متخصصة لضبط أسلوب النموذج وتوجيه المحادثة بدقة لمهمتك.',
    launchTool: 'بدء الاستخدام',
    activeToolLabel: 'الأداة النشطة',
    exitTool: 'العودة للوضع العام',
    settingsTitle: 'إعدادات NOTHING AI',
    settingsSubtitle: 'خصّص اللغة والمظهر والنماذج الافتراضية وأدر مفاتيح API بأمان تام.',
    tabGeneral: 'التفضيلات العامة',
    tabApiKeys: 'مفاتيح API والنماذج',
    tabAccount: 'الحساب والخصوصية',
    languageLabel: 'لغة الواجهة',
    themeLabel: 'المظهر',
    themeLight: 'فاتح',
    themeDark: 'داكن',
    themeSystem: 'النظام',
    defaultModelLabel: 'النموذج الافتراضي',
    defaultSearchLabel: 'تفعيل البحث الذكي تلقائياً للأسئلة الحديثة',
    saveHistoryLabel: 'حفظ سجل المحادثات في حسابك',
    clearAllChats: 'مسح جميع المحادثات',
    vaultTitle: 'خزنة مفاتيح API المشفّرة',
    vaultSubtitle: 'تُشفر المفاتيح وتُحفظ على الخادم فقط لإجراء الاتصالات المباشرة ولا تُعرض أبداً في الواجهة.',
    apiKeyPlaceholder: 'أدخل مفتاح API للتحقق والحفظ...',
    testKeyBtn: 'اختبار الاتصال',
    saveKeyBtn: 'حفظ المفتاح',
    removeKeyBtn: 'إزالة',
    connectedServer: 'متصل عبر الخادم',
    connectedVault: 'متصل بمفتاحك المشفّر',
    notConnected: 'غير متصل',
    profileTitle: 'الملف الشخصي والبيانات',
    deleteAccountBtn: 'حذف الحساب وجميع البيانات نهائياً',
    deleteAccountConfirm: 'هل أنت متأكد؟ سيتم حذف جميع المحادثات والصور والإعدادات المحفوظة نهائياً.',
    confirmAction: 'تأكيد الحذف النهائي',
    suggestions: [
      {
        title: 'بحث مباشر بالويب',
        prompt: 'ما هي أحدث التطورات في نماذج الذكاء الاصطناعي مفتوحة المصدر هذا الأسبوع مع ذكر المصادر؟',
      },
      {
        title: 'هندسة الأكواد',
        prompt: 'اكتب دالة TypeScript متكاملة للتحقق من صحة البيانات مع معالجة الأخطاء واختبارات وحدة.',
      },
      {
        title: 'تحليل وتلخيص',
        prompt: 'ساعدني في هيكلة خطة إطلاق منتج تقني جديد خلال 30 يوماً مع أهم مؤشرات الأداء.',
      },
      {
        title: 'حل المسائل الرياضية',
        prompt: 'حل المعادلة التفاضلية y\' + 2y = e^(-x) خطوة بخطوة مع التحقق من النتيجة.',
      },
    ],
  },
  en: {
    brandTagline: 'Multi-Model Artificial Intelligence',
    navChat: 'Chat',
    navImages: 'Image Studio',
    navTools: 'AI Tools',
    navSettings: 'Settings',
    newChat: 'New Chat',
    searchHistory: 'Search conversations...',
    pinnedChats: 'Pinned',
    recentChats: 'Recent',
    noChatsYet: 'No saved conversations yet.',
    signInGoogle: 'Sign in with Google',
    signOut: 'Sign out',
    guestMode: 'Local Session',
    heroTitle: 'What would you like to explore?',
    heroSubtitle: 'Switch seamlessly across AI models, ground answers with live web search citations, and analyze files or images.',
    composerPlaceholder: 'Ask anything, paste code, or attach PDF, DOCX, TXT, or images...',
    webSearch: 'Web Search',
    webSearchAuto: 'Auto',
    webSearchOn: 'On',
    webSearchOff: 'Off',
    attachFiles: 'Attach files or images',
    send: 'Send',
    stop: 'Stop',
    thinkingLabel: 'Reasoning and composing response...',
    thinkingProcess: 'Thinking Process',
    thinkingToggleLabel: 'Deep Thinking',
    streamingLabel: 'Generating...',
    copy: 'Copy',
    copied: 'Copied',
    regenerate: 'Regenerate',
    edit: 'Edit',
    saveAndResend: 'Save & Resend',
    cancel: 'Cancel',
    deleteMessage: 'Delete message',
    deleteConversation: 'Delete conversation',
    pinConversation: 'Pin',
    sourcesTitle: 'Web Sources',
    verifiedSource: 'Verified',
    unverifiedSource: 'Web Result',
    openSource: 'Open source',
    modelConnected: 'Connected',
    modelRequiresKey: 'API Key Required',
    configureKey: 'Configure Key',
    imageStudioTitle: 'AI Image Studio',
    imageStudioSubtitle: 'Generate vector art immediately or photorealistic artwork via Hugging Face FLUX.1 & OpenAI.',
    imagePromptPlaceholder: 'Describe your scene in detail: subject, lighting, lens, materials, mood...',
    imageStyleLabel: 'Artistic Style',
    imageRatioLabel: 'Aspect Ratio',
    imageQualityLabel: 'Quality',
    imageCountLabel: 'Images',
    imageModelLabel: 'Model',
    referenceImageLabel: 'Reference Image (Optional)',
    uploadReferenceImage: 'Upload reference',
    clearReference: 'Clear',
    generateImageBtn: 'Generate Image',
    generatingImages: 'Synthesizing image...',
    enhancePromptBtn: 'Enhance Prompt',
    enhancingPrompt: 'Enhancing prompt...',
    vectorBuiltInNotice: 'NoThing Vector Art runs built-in without external keys. Connect Hugging Face (FLUX.1) or OpenAI for raster photorealism.',
    galleryTitle: 'Saved Gallery',
    galleryEmpty: 'Your generated images will appear here once created.',
    downloadImage: 'Download',
    reusePrompt: 'Edit & Re-run',
    sendToChat: 'Discuss in Chat',
    deleteImage: 'Delete',
    imageKeyNotice: 'This raster model requires an API key in Settings -> API Keys, or select NoThing Vector Art for instant built-in synthesis.',
    toolsTitle: 'Specialized AI Tools',
    toolsSubtitle: 'Select a dedicated mode to tune model instructions and starter workflows.',
    launchTool: 'Open in Chat',
    activeToolLabel: 'Active Tool',
    exitTool: 'General Mode',
    settingsTitle: 'NOTHING AI Settings',
    settingsSubtitle: 'Configure language, theme, default models, and encrypted provider keys.',
    tabGeneral: 'General',
    tabApiKeys: 'API Keys & Models',
    tabAccount: 'Account & Privacy',
    languageLabel: 'Interface Language',
    themeLabel: 'Appearance',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeSystem: 'System',
    defaultModelLabel: 'Default Model',
    defaultSearchLabel: 'Auto-trigger Web Search for time-sensitive queries',
    saveHistoryLabel: 'Persist conversation history to your account',
    clearAllChats: 'Clear all conversations',
    vaultTitle: 'Encrypted Provider Key Vault',
    vaultSubtitle: 'Keys are verified live, encrypted server-side, and never exposed in browser code.',
    apiKeyPlaceholder: 'Paste provider API key to verify & store...',
    testKeyBtn: 'Test Key',
    saveKeyBtn: 'Verify & Save',
    removeKeyBtn: 'Remove',
    connectedServer: 'Connected via Server',
    connectedVault: 'Connected via Encrypted Key',
    notConnected: 'Not Connected',
    profileTitle: 'Account & Data Control',
    deleteAccountBtn: 'Delete Account & All Data',
    deleteAccountConfirm: 'Are you sure? All saved conversations, gallery images, and preferences will be permanently erased.',
    confirmAction: 'Confirm Permanent Deletion',
    suggestions: [
      {
        title: 'Live Web Research',
        prompt: 'What are the most notable AI engineering releases this week? Include verified sources.',
      },
      {
        title: 'TypeScript Architecture',
        prompt: 'Design a clean, resilient retry wrapper with exponential backoff and unit tests in TypeScript.',
      },
      {
        title: 'Executive Briefing',
        prompt: 'Create a 30-day technical launch checklist for a multi-tenant SaaS product.',
      },
      {
        title: 'Step-by-Step Math',
        prompt: 'Solve the differential equation y\' + 2y = e^(-x) step by step and verify the solution.',
      },
    ],
  },
  fr: {
    brandTagline: 'Plateforme IA Multi-Modèles',
    navChat: 'Discussion',
    navImages: 'Studio Images',
    navTools: 'Outils IA',
    navSettings: 'Paramètres',
    newChat: 'Nouvelle discussion',
    searchHistory: 'Rechercher dans l’historique...',
    pinnedChats: 'Épinglées',
    recentChats: 'Récentes',
    noChatsYet: 'Aucune discussion enregistrée.',
    signInGoogle: 'Se connecter avec Google',
    signOut: 'Déconnexion',
    guestMode: 'Session locale',
    heroTitle: 'Que souhaitez-vous explorer ?',
    heroSubtitle: 'Basculez entre plusieurs modèles IA, enrichissez vos réponses via la recherche Web et analysez vos fichiers.',
    composerPlaceholder: 'Posez une question, collez du code ou joignez PDF, DOCX, TXT ou images...',
    webSearch: 'Recherche Web',
    webSearchAuto: 'Auto',
    webSearchOn: 'Activée',
    webSearchOff: 'Désactivée',
    attachFiles: 'Joindre des fichiers ou images',
    send: 'Envoyer',
    stop: 'Arrêter',
    thinkingLabel: 'Analyse et rédaction en cours...',
    thinkingProcess: 'Processus de réflexion',
    thinkingToggleLabel: 'Réflexion approfondie',
    streamingLabel: 'Génération...',
    copy: 'Copier',
    copied: 'Copié',
    regenerate: 'Régénérer',
    edit: 'Modifier',
    saveAndResend: 'Enregistrer et renvoyer',
    cancel: 'Annuler',
    deleteMessage: 'Supprimer le message',
    deleteConversation: 'Supprimer la discussion',
    pinConversation: 'Épingler',
    sourcesTitle: 'Sources Web vérifiées',
    verifiedSource: 'Vérifiée',
    unverifiedSource: 'Résultat Web',
    openSource: 'Ouvrir la source',
    modelConnected: 'Connecté',
    modelRequiresKey: 'Clé API requise',
    configureKey: 'Configurer',
    imageStudioTitle: 'Studio de Génération d’Images',
    imageStudioSubtitle: 'Créez des illustrations vectorielles intégrées ou des visuels photoréalistes via FLUX.1 & OpenAI.',
    imagePromptPlaceholder: 'Décrivez la scène : sujet, lumière, composition, style, ambiance...',
    imageStyleLabel: 'Style artistique',
    imageRatioLabel: 'Format',
    imageQualityLabel: 'Qualité',
    imageCountLabel: 'Nombre',
    imageModelLabel: 'Modèle',
    referenceImageLabel: 'Image de référence (Optionnel)',
    uploadReferenceImage: 'Importer une image',
    clearReference: 'Effacer',
    generateImageBtn: 'Générer l’image',
    generatingImages: 'Génération en cours...',
    enhancePromptBtn: 'Améliorer le prompt',
    enhancingPrompt: 'Amélioration...',
    vectorBuiltInNotice: 'NoThing Vector Art fonctionne sans clé externe. Connectez Hugging Face (FLUX.1) ou OpenAI pour le photoréalisme.',
    galleryTitle: 'Galerie enregistrée',
    galleryEmpty: 'Vos images générées apparaîtront ici.',
    downloadImage: 'Télécharger',
    reusePrompt: 'Modifier et relancer',
    sendToChat: 'Discuter dans le chat',
    deleteImage: 'Supprimer',
    imageKeyNotice: 'Ce modèle nécessite une clé API dans Paramètres -> Clés API, ou choisissez NoThing Vector Art.',
    toolsTitle: 'Suite d’Outils IA',
    toolsSubtitle: 'Choisissez un assistant spécialisé pour adapter le comportement du modèle à votre tâche.',
    launchTool: 'Ouvrir dans le chat',
    activeToolLabel: 'Outil actif',
    exitTool: 'Mode général',
    settingsTitle: 'Paramètres NOTHING AI',
    settingsSubtitle: 'Gérez la langue, le thème, les modèles par défaut et vos clés API chiffrées.',
    tabGeneral: 'Général',
    tabApiKeys: 'Clés API & Modèles',
    tabAccount: 'Compte & Confidentialité',
    languageLabel: 'Langue de l’interface',
    themeLabel: 'Thème',
    themeLight: 'Clair',
    themeDark: 'Sombre',
    themeSystem: 'Système',
    defaultModelLabel: 'Modèle par défaut',
    defaultSearchLabel: 'Activer automatiquement la recherche Web pour les questions récentes',
    saveHistoryLabel: 'Enregistrer l’historique sur votre compte',
    clearAllChats: 'Effacer toutes les discussions',
    vaultTitle: 'Coffre-fort de Clés API Chiffré',
    vaultSubtitle: 'Les clés sont testées, chiffrées côté serveur et ne sont jamais exposées dans le navigateur.',
    apiKeyPlaceholder: 'Collez votre clé API pour tester et enregistrer...',
    testKeyBtn: 'Tester',
    saveKeyBtn: 'Vérifier & Enregistrer',
    removeKeyBtn: 'Supprimer',
    connectedServer: 'Connecté via serveur',
    connectedVault: 'Connecté via clé chiffrée',
    notConnected: 'Non connecté',
    profileTitle: 'Profil & Données',
    deleteAccountBtn: 'Supprimer le compte et les données',
    deleteAccountConfirm: 'Confirmer ? Toutes vos discussions, images et préférences seront définitivement supprimées.',
    confirmAction: 'Confirmer la suppression',
    suggestions: [
      {
        title: 'Recherche Web en direct',
        prompt: 'Quelles sont les dernières avancées en intelligence artificielle cette semaine avec sources ?',
      },
      {
        title: 'Architecture TypeScript',
        prompt: 'Concevez une fonction TypeScript robuste avec gestion des erreurs et tests unitaires.',
      },
      {
        title: 'Plan de lancement',
        prompt: 'Élaborez un plan de lancement technique sur 30 jours pour une application SaaS moderne.',
      },
      {
        title: 'Mathématiques pas à pas',
        prompt: 'Résolvez l’équation différentielle y\' + 2y = e^(-x) étape par étape et vérifiez le résultat.',
      },
    ],
  },
};
