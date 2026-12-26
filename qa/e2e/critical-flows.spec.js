import { test, expect } from "@playwright/test";

test("no horizontal overflow on public and auth routes", async ({ page }) => {
  for (const url of ["/", "/about", "/features", "/how-it-works", "/contact", "/login", "/register", "/forgot-password"]) {
    await page.goto(url);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, url).toBeLessThanOrEqual(0);
  }
});

test("landing page renders Midnight Indigo theme, switches preview roles, and toggles light theme", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Manage Your Final Year Project");
  // Interactive 3-role dashboard preview
  await page.getByRole("tab", { name: /supervisor/i }).click();
  await expect(page.getByText("Dr. Imran Qureshi")).toBeVisible();
  await page.getByRole("tab", { name: /admin/i }).click();
  await expect(page.getByText("Prof. Nadia Rehman")).toBeVisible();
  // Dark <-> Light theme toggle
  await page.getByRole("button", { name: /switch to ice white light theme/i }).first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: /switch to midnight indigo dark theme/i }).first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("register page never exposes a role selector and validates empty form", async ({ page }) => {
  await page.goto("/register");
  await expect(page.locator('[name="role"]')).toHaveCount(0);
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page.getByText("Enter your full name.")).toBeVisible();
});

test("login and forgot-password forms validate empty submissions client-side", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page.getByText("Enter the email you registered with.")).toBeVisible();
  await expect(page.getByText("Enter your password.")).toBeVisible();

  await page.goto("/forgot-password");
  await page.getByRole("button", { name: /send reset link/i }).click();
  await expect(page.getByText("Enter the email linked to your account.")).toBeVisible();
});

test("unauthenticated role dashboards redirect to /login", async ({ page }) => {
  for (const url of ["/student/dashboard", "/supervisor/dashboard", "/admin/dashboard", "/admin/contact", "/admin/departments", "/admin/sessions"]) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/login/);
  }
});

test("contact form validates client-side before sending", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: /send message/i }).click();
  await expect(page.getByText(/enter your full name/i)).toBeVisible();
});

test("mobile menu toggles on narrow viewport and keyboard Tab focus is visible", async ({ page, viewport }) => {
  await page.goto("/");
  if (viewport && viewport.width < 1024) {
    await page.getByRole("button", { name: /open menu/i }).click();
    await expect(page.locator("#mobile-nav")).toBeVisible();
    await page.keyboard.press("Escape");
  }
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();
});
