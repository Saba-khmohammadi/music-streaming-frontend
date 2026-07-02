import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development", // تو حالت dev غیرفعال باشه که اذیت نکنه
  register: true,
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  // اگر تنظیمات دیگه‌ای اینجا داشتی، دست نزن و بذار بمونن
  reactStrictMode: true, 
};

export default withPWA(nextConfig);