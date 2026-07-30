import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e', 
  fullyParallel: true,    
  retries: 0,           
  reporter: 'html',   
  
  use: {
    baseURL: 'http://localhost:3000', 
    screenshot: 'only-on-failure',   
  },

  projects: [
    {
      name: 'Google Chrome',
      use: { 
        ...devices['Desktop Chrome'],
        channel: 'chrome' 
      },
    },
  ],
});