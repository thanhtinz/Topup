import { prisma } from "./db";
import type { Prisma } from "@/generated/prisma/client";


type Tx = Prisma.TransactionClient;

async function dispatchEventMail(userId: number, kind: string, title: string, body: string, link?: string) {
  try {
    const { mailEventSettingKey, sendEventMail, isMailConfigured } = await import("./mailer");
    const key = mailEventSettingKey(kind);
    if (!key) return;
    const { getSettings } = await import("./settings");
    const s = await getSettings();
    if (s[key] === "0") return;
    if (!(await isMailConfigured())) return;
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (!u?.email) return;
    await sendEventMail(u.email, title, body, link);
  } catch {
  }
}

export async function notifyUser(userId: number, kind: string, title: string, body: string, link?: string, tx?: Tx) {
  try {
    const db = tx ?? prisma;
    await db.notification.create({ data: { userId, kind, title, body, link } });
  } catch {
  }
  void dispatchEventMail(userId, kind, title, body, link);
}

export async function getNotifications(userId: number, take = 10) {
  return prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take });
}

export async function countUnread(userId: number) {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

export async function markAllRead(userId: number) {
  await prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
}
