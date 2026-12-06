import { expect, test } from "vitest";
import { renderMessageWithoutLink } from "@/lib/tracking/message";
import { parseMessageMedia } from "@/lib/instagram/message-media";
test("strip", () => {
  const r = (m: string) => renderMessageWithoutLink({ message: m, commenterName: "ana" });
  expect(r("Oi, {username}! Aqui está o seu acesso: {link}. Se tiver qualquer dúvida, é só responder.")).toBe("Oi, ana! Aqui está o seu acesso. Se tiver qualquer dúvida, é só responder.");
  expect(r("Seu link: {link}")).toBe("Seu link:");
  expect(r("Acesse {link} e aproveite!")).toBe("Acesse e aproveite!");
  expect(r("Confira aqui {link}!")).toBe("Confira aqui!");
  expect(r("Horário: 9h às 18h. Link {link}")).toBe("Horário: 9h às 18h. Link");
});
test("template", () => {
  const m = parseMessageMedia({ attachments: { data: [{ generic_template: { title: "Oi", cta: [{ title: "Receber agora", type: "postback" }, { title: "Quero", url: "https://x", type: "web_url" }] } }] } });
  expect(m.items[0]).toEqual({ type: "template", title: "Oi", subtitle: undefined, buttons: [{ title: "Receber agora", url: undefined }, { title: "Quero", url: "https://x" }] });
});
