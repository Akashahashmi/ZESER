import { relations } from 'drizzle-orm';
import { integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import type { CartItem } from '../types/zeser.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  referenceId: text('reference_id').notNull().unique(),
  restaurantId: text('restaurant_id').notNull(),
  restaurantName: text('restaurant_name').notNull(),
  fulfillmentMode: text('fulfillment_mode').notNull(),
  itemsJson: jsonb('items_json').$type<CartItem[]>().notNull(),
  subtotalInr: integer('subtotal_inr').notNull(),
  demoDeliveryFeeInr: integer('demo_delivery_fee_inr').notNull(),
  demoTaxesInr: integer('demo_taxes_inr').notNull(),
  totalInr: integer('total_inr').notNull(),
  status: text('status').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  orders: many(orders),
}));

export const ordersRelations = relations(orders, ({ one }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
}));
