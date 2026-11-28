// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub } from "react-router";
import { feedbackCopy } from "~/lib/feedback/messages";

const harness = vi.hoisted(() => {
  const values = new Map<string, string>();
  const inserts = vi.fn(async () => undefined);
  return {
    inserts,
    store: {
      values,
      get: async (key: string) => values.get(key) ?? null,
      put: async (key: string, value: string) => {
        values.set(key, value);
      },
    },
  };
});

vi.mock("~/lib/appContext", () => ({
  getAppContext: () => ({
    db: { insert: () => ({ values: harness.inserts }) },
    measurer: {
      time: (_name: string, fn: () => Promise<unknown>) => fn(),
    },
    cloudflare: {
      env: { VIDIK_CACHE: harness.store, ENVIRONMENT: "prod" },
    },
    kvCache: {},
  }),
}));

import ContactPage, { action } from "~/routes/contact";

function renderForm() {
  const Stub = createRoutesStub([
    {
      path: "/kontakt",
      Component: ContactPage,
      action,
    },
  ]);
  const user = userEvent.setup({ delay: null });
  render(<Stub initialEntries={["/kontakt"]} />);
  return user;
}

function messageBox() {
  return screen.getByRole("textbox", {
    name: "Sporočilo",
  }) as HTMLTextAreaElement;
}

function emailBox() {
  return screen.getByRole("textbox", {
    name: "E-pošta za odgovor (neobvezno)",
  }) as HTMLInputElement;
}

async function send(user: ReturnType<typeof userEvent.setup>, message: string) {
  const box = messageBox();
  await user.clear(box);
  await user.type(box, message);
  await user.click(screen.getByRole("button", { name: "Pošlji" }));
}

beforeEach(() => {
  harness.inserts.mockClear();
  harness.store.values.clear();
});

afterEach(() => {
  cleanup();
});

describe("kontakt form errors", () => {
  it("shows a validation error next to the button and keeps what was typed", async () => {
    const user = renderForm();
    await user.click(screen.getByRole("radio", { name: "Napaka na strani" }));
    await user.type(emailBox(), "jaz@example.si");
    await send(user, "   ");

    const alert = await screen.findByRole("alert");
    const button = screen.getByRole("button", { name: "Pošlji" });
    expect(alert.textContent).toBe(feedbackCopy.messageEmpty);
    expect(alert.parentElement?.contains(button)).toBe(true);
    expect(messageBox().value).toBe("   ");
    expect(emailBox().value).toBe("jaz@example.si");
    expect(
      (
        screen.getByRole("radio", {
          name: "Napaka na strani",
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
    expect(screen.queryByText("Hvala, sporočilo smo prejeli.")).toBeNull();
    expect(screen.queryByText("Prišlo je do nepričakovane napake.")).toBeNull();
    expect(harness.inserts).not.toHaveBeenCalled();
  });

  it("shows an invalid email from the server without clearing the form", async () => {
    const user = renderForm();
    const message = "Stran se ni naložila do konca.";
    await user.type(messageBox(), message);
    await user.type(emailBox(), "ne-velja");
    document.querySelector("form")?.setAttribute("novalidate", "");
    await user.click(screen.getByRole("button", { name: "Pošlji" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(feedbackCopy.emailInvalid);
    expect(
      alert.parentElement?.contains(
        screen.getByRole("button", { name: "Pošlji" }),
      ),
    ).toBe(true);
    expect(messageBox().value).toBe(message);
    expect(emailBox().value).toBe("ne-velja");
    expect(emailBox().getAttribute("aria-invalid")).toBe("true");
    expect(harness.inserts).not.toHaveBeenCalled();
  });

  it("shows the rate-limit message and leaves the rejected text in the form", async () => {
    const user = renderForm();

    for (let i = 1; i <= 5; i++) {
      await send(user, `Sporocilo stevilka ${i} je dovolj dolgo`);
      expect((await screen.findByRole("status")).textContent).toContain(
        "Hvala, sporočilo smo prejeli.",
      );
      await user.click(
        screen.getByRole("button", { name: "Napiši novo sporočilo" }),
      );
    }

    const rejected = "Sporocilo stevilka 6 je dovolj dolgo";
    await send(user, rejected);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(feedbackCopy.rateBurst);
    expect(
      alert.parentElement?.contains(
        screen.getByRole("button", { name: "Pošlji" }),
      ),
    ).toBe(true);
    expect(messageBox().value).toBe(rejected);
    expect(screen.getByRole("heading", { name: "Kontakt" })).toBeTruthy();
    expect(screen.queryByText("Hvala, sporočilo smo prejeli.")).toBeNull();
    expect(screen.queryByText("Prišlo je do nepričakovane napake.")).toBeNull();
    expect(harness.inserts).toHaveBeenCalledTimes(5);
  });

  it("shows a duplicate submission without replacing the form", async () => {
    const user = renderForm();
    const message = "Enako sporocilo za preverjanje podvojitve";
    await send(user, message);
    expect(await screen.findByRole("status")).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Napiši novo sporočilo" }),
    );
    await send(user, message);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(feedbackCopy.duplicate);
    expect(messageBox().value).toBe(message);
    expect(harness.inserts).toHaveBeenCalledOnce();
  });
});
