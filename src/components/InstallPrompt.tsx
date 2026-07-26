// فایل src/components/InstallPrompt.tsx را این‌گونه اصلاح کنید
'use client';
import { useEffect } from 'react';

export default function InstallPrompt() {
  useEffect(() => {
    let deferredPrompt: any = null; // مقدار اولیه را null بگذارید
    const button = document.getElementById('install-button');

    window.addEventListener('beforeinstallprompt', (e: any) => {
      e.preventDefault();
      deferredPrompt = e;
      console.log('رویداد نصب آماده است'); // این را در کنسول چک کنید
      button?.classList.remove('hidden');
    });

    button?.addEventListener('click', async () => {
      console.log('دکمه کلیک شد', deferredPrompt); // اینجا چک کنید آیا null است یا نه
      if (!deferredPrompt) {
        alert('مرورگر هنوز اجازه نصب نداده است. شرایط لازم را چک کنید.');
        return;
      }
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      console.log(`User response: ${outcome}`);
      deferredPrompt = null;
      button?.classList.add('hidden');
    });
  }, []);

  return null;
}