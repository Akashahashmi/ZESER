import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { orders, users } from './schema.ts';
import type { CartItem, OrderSummary } from '../types/zeser.ts';

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function getOrdersForUser(uid: string, email: string): Promise<OrderSummary[]> {
  try {
    await getOrCreateUser(uid, email);
    const rows = await db
      .select({
        referenceId: orders.referenceId,
        restaurantId: orders.restaurantId,
        restaurantName: orders.restaurantName,
        fulfillmentMode: orders.fulfillmentMode,
        itemsJson: orders.itemsJson,
        subtotalInr: orders.subtotalInr,
        demoDeliveryFeeInr: orders.demoDeliveryFeeInr,
        demoTaxesInr: orders.demoTaxesInr,
        totalInr: orders.totalInr,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .innerJoin(users, eq(orders.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(orders.createdAt))
      .limit(20);

    return rows.map((row) => ({
      referenceId: row.referenceId,
      restaurantId: row.restaurantId,
      restaurantName: row.restaurantName,
      fulfillmentMode: row.fulfillmentMode === 'pickup' ? 'pickup' : 'delivery',
      items: row.itemsJson,
      subtotalInr: row.subtotalInr,
      demoDeliveryFeeInr: row.demoDeliveryFeeInr,
      demoTaxesInr: row.demoTaxesInr,
      totalInr: row.totalInr,
      isDemoOrder: true,
      status: 'Demo Confirmation Recorded (No Live Partner Dispatch)',
      placedAt: row.createdAt ? row.createdAt.toISOString() : undefined,
    }));
  } catch (error) {
    console.error('Database order history query failed:', error);
    throw new Error('Could not load saved orders right now.', { cause: error });
  }
}

export class OrderConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrderConflictError';
  }
}

export async function createOrderForUser(
  uid: string,
  email: string,
  order: {
    referenceId: string;
    restaurantId: string;
    restaurantName: string;
    fulfillmentMode: 'delivery' | 'pickup';
    items: CartItem[];
    subtotalInr: number;
    demoDeliveryFeeInr: number;
    demoTaxesInr: number;
    totalInr: number;
    status: string;
  }
): Promise<OrderSummary> {
  try {
    const dbUser = await getOrCreateUser(uid, email);

    // Check for existing referenceId to ensure idempotency for the same user
    // and prevent cross-user order reference collisions or hijacking.
    const existingRows = await db
      .select()
      .from(orders)
      .where(eq(orders.referenceId, order.referenceId))
      .limit(1);

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      if (existing.userId !== dbUser.id) {
        throw new OrderConflictError('Order reference conflict. Please retry confirmation.');
      }
      return {
        referenceId: existing.referenceId,
        restaurantId: existing.restaurantId,
        restaurantName: existing.restaurantName,
        fulfillmentMode: existing.fulfillmentMode === 'pickup' ? 'pickup' : 'delivery',
        items: existing.itemsJson,
        subtotalInr: existing.subtotalInr,
        demoDeliveryFeeInr: existing.demoDeliveryFeeInr,
        demoTaxesInr: existing.demoTaxesInr,
        totalInr: existing.totalInr,
        isDemoOrder: true,
        status: 'Demo Confirmation Recorded (No Live Partner Dispatch)',
        placedAt: existing.createdAt ? existing.createdAt.toISOString() : undefined,
      };
    }

    const inserted = await db
      .insert(orders)
      .values({
        userId: dbUser.id,
        referenceId: order.referenceId,
        restaurantId: order.restaurantId,
        restaurantName: order.restaurantName,
        fulfillmentMode: order.fulfillmentMode,
        itemsJson: order.items,
        subtotalInr: order.subtotalInr,
        demoDeliveryFeeInr: order.demoDeliveryFeeInr,
        demoTaxesInr: order.demoTaxesInr,
        totalInr: order.totalInr,
        status: order.status,
      })
      .returning();

    const row = inserted[0];
    if (!row) {
      throw new Error('Failed to record order.');
    }

    return {
      referenceId: row.referenceId,
      restaurantId: row.restaurantId,
      restaurantName: row.restaurantName,
      fulfillmentMode: row.fulfillmentMode === 'pickup' ? 'pickup' : 'delivery',
      items: row.itemsJson,
      subtotalInr: row.subtotalInr,
      demoDeliveryFeeInr: row.demoDeliveryFeeInr,
      demoTaxesInr: row.demoTaxesInr,
      totalInr: row.totalInr,
      isDemoOrder: true,
      status: 'Demo Confirmation Recorded (No Live Partner Dispatch)',
      placedAt: row.createdAt ? row.createdAt.toISOString() : new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof OrderConflictError) {
      throw error;
    }
    console.error('Database order insert failed:', error);
    throw new Error('Could not save order to your account right now.', { cause: error });
  }
}
