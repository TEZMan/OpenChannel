export const keys = {
  org: (orgId: string) => `ORG#${orgId}`,
  conv: (conversationId: string) => `CONV#${conversationId}`,
  user: (userId: string) => `USER#${userId}`,
  member: (userId: string) => `MEMBER#${userId}`,
  conversation: (conversationId: string) => `CONV#${conversationId}`,
  messageSk: (createdAt: string, messageId: string) => `MSG#${createdAt}#${messageId}`,
  notif: (userId: string) => `NOTIF_PREF#${userId}`,
  dmPair: (a: string, b: string) => `DM_PAIR#${[a, b].sort().join('#')}`,
  extRefRequest: (ref: string) => `EXTREF#REQUEST#${ref}`,
  reportSk: (createdAt: string, reportId: string) => `REPORT#${createdAt}#${reportId}`,
  banSk: (banId: string) => `BAN#${banId}`,
};
