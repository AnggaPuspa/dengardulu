export type WalkthroughStep = {
  target?: string;
  title_en: string;
  title_id: string;
  desc_en: string;
  desc_id: string;
};

export const homepageSteps: WalkthroughStep[] = [
  {
    title_en: 'Welcome to DengarDulu!',
    title_id: 'Selamat datang di DengarDulu!',
    desc_en: 'Your AI shield against voice scams. Let us show you around.',
    desc_id: 'Perisai AI Anda terhadap penipuan suara. Mari kami tunjukkan.',
  },
  {
    target: '[data-tour="easy-mode"]',
    title_en: 'Easy Mode',
    title_id: 'Mode Mudah',
    desc_en: 'Tap here to enable Easy Mode — larger text, simpler layout for comfortable reading.',
    desc_id: 'Ketuk di sini untuk mengaktifkan Mode Mudah — teks lebih besar, tampilan lebih ringkas.',
  },
  {
    target: '[data-tour="lang-switch"]',
    title_en: 'Language',
    title_id: 'Bahasa',
    desc_en: 'Switch between English and Bahasa Indonesia here.',
    desc_id: 'Ganti bahasa Inggris dan Bahasa Indonesia di sini.',
  },
  {
    target: '[data-tour="cta-check"]',
    title_en: 'Start Checking',
    title_id: 'Mulai Periksa',
    desc_en: 'Got a suspicious voice note? Tap here to start checking.',
    desc_id: 'Ada pesan suara mencurigakan? Ketuk di sini untuk mulai memeriksa.',
  },
  {
    title_en: 'How It Works',
    title_id: 'Cara Kerjanya',
    desc_en: 'Scroll down to learn how DengarDulu protects you in 3 steps.',
    desc_id: 'Gulir ke bawah untuk tahu 3 langkah perlindungan DengarDulu.',
  },
];

export const analyzeSteps: WalkthroughStep[] = [
  {
    target: '[data-tour="dropzone"]',
    title_en: 'Upload Voice Note',
    title_id: 'Unggah Pesan Suara',
    desc_en: 'Upload or drag a voice note here. You can also share directly from WhatsApp!',
    desc_id: 'Unggah atau seret pesan suara di sini. Bisa juga dibagikan langsung dari WhatsApp!',
  },
  {
    target: '[data-tour="phone-input"]',
    title_en: 'Caller Phone',
    title_id: 'Nomor Penelepon',
    desc_en: 'Optionally enter the caller\'s phone number to check scam databases.',
    desc_id: 'Masukkan nomor penelepon (opsional) untuk memeriksa basis data penipuan.',
  },
  {
    target: '[data-tour="role-selector"]',
    title_en: 'Caller Identity',
    title_id: 'Identitas Penelepon',
    desc_en: 'Who did the caller claim to be? This helps our AI detect role-specific scam patterns.',
    desc_id: 'Penelepon mengaku sebagai siapa? Ini membantu AI mendeteksi pola penipuan sesuai peran.',
  },
  {
    target: '[data-tour="start-btn"]',
    title_en: 'Start Analysis',
    title_id: 'Mulai Analisis',
    desc_en: 'Once ready, tap here. Results appear in about 15 seconds!',
    desc_id: 'Setelah siap, ketuk di sini. Hasil muncul dalam sekitar 15 detik!',
  },
];
