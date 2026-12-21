import { expect, test } from "@playwright/test";

test.describe("Portada Lockbridge", () => {
  test("muestra marca, tipografías, tarjetas y foco visible", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle(/Lockbridge/);

    const logo = page.getByRole("img", { name: "Lockbridge Capital" });
    await expect(logo).toBeVisible();
    await expect
      .poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);

    const heading = page.getByRole("heading", {
      level: 1,
      name: "Un solo sistema para invertir, originar y supervisar",
    });
    await expect(heading).toBeVisible();

    const headingFont = await heading.evaluate((el) => getComputedStyle(el).fontFamily);
    expect(headingFont).toContain("Michroma");

    const bodyFont = await page.locator("body").evaluate((el) => getComputedStyle(el).fontFamily);
    expect(bodyFont).toContain("Poppins");

    await expect(page.getByRole("link", { name: /Portal del inversionista/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Originación y comité/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Backoffice/ })).toBeVisible();

    const firstCard = page.locator("a.lb-card").first();
    for (let i = 0; i < 5; i += 1) {
      if (await firstCard.evaluate((el) => document.activeElement === el)) {
        break;
      }
      await page.keyboard.press("Tab");
    }
    await expect(firstCard).toBeFocused();

    const outline = await firstCard.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      };
    });
    expect(outline.outlineStyle).toBe("solid");
    expect(outline.outlineWidth).toBe("2px");
  });

  test("navega a cada portal y vuelve al inicio", async ({ page }) => {
    const portals = [
      {
        linkName: /Portal del inversionista/,
        path: "/inversionista",
        heading: "Portal del inversionista",
      },
      {
        linkName: /Originación y comité/,
        path: "/equipo",
        heading: "Originación, comité y supervisión",
      },
      {
        linkName: /Backoffice/,
        path: "/backoffice",
        heading: "Backoffice",
      },
    ];

    await page.goto("/");

    for (const portal of portals) {
      await page.getByRole("link", { name: portal.linkName }).click();
      await expect(page).toHaveURL(new RegExp(`${portal.path}$`));
      await expect(page.getByRole("heading", { level: 1, name: portal.heading })).toBeVisible();

      await page.getByRole("link", { name: "← Volver al inicio" }).click();
      await expect(page).toHaveURL(/\/$/);
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "Un solo sistema para invertir, originar y supervisar",
        }),
      ).toBeVisible();
    }
  });
});
