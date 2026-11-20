import { relations } from "drizzle-orm/relations";
import { users, activityLogs, vaultDocuments } from "./schema";

export const activityLogsRelations = relations(activityLogs, ({one}) => ({
	user: one(users, {
		fields: [activityLogs.userId],
		references: [users.id]
	}),
}));

export const usersRelations = relations(users, ({many}) => ({
	activityLogs: many(activityLogs),
	vaultDocuments: many(vaultDocuments),
}));

export const vaultDocumentsRelations = relations(vaultDocuments, ({one}) => ({
	user: one(users, {
		fields: [vaultDocuments.userId],
		references: [users.id]
	}),
}));