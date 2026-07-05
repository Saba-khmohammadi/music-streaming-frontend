let audio: HTMLAudioElement | null = null;

export const setNotificationSound = (url: string | null) => {
  if (!url) return;

  audio = new Audio(url);
  audio.preload = 'auto';
};

export const playNotificationSound = () => {
  if (!audio) return;

  // جلوگیری از fail شدن autoplay
  audio.currentTime = 0;
  audio.play().catch(() => {
    // اگر مرورگر بلاک کرد، بی‌صدا رد میشه
  });
};