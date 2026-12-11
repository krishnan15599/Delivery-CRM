import { mockStorage, delay } from './mockStorage';
import { isGuestSession } from './authService';
import { deliveryService } from './deliveryService';
import type {
  Collection,
  CollectionFilter,
  CollectionSummary,
  SettleCollectionInput,
} from '../types/collection';
import type { PaginatedResponse } from '../types/common';

export const collectionService = {
  async getCollections(filter: CollectionFilter = {}): Promise<PaginatedResponse<Collection>> {
    if (!isGuestSession()) {
      const delRes = await deliveryService.getDeliveries({ pageSize: 100 });
      let items: Collection[] = delRes.data
        .filter((d) => (d.codAmount || 0) > 0)
        .map((d) => ({
          id: `COL-${d.id}`,
          deliveryId: d.id,
          trackingNumber: d.trackingNumber,
          customerName: d.customerName,
          agentId: d.agentId || '',
          agentName: d.agentName || 'Unassigned',
          amount: d.codAmount || d.amount || 0,
          paymentMode: 'Cash',
          status:
            d.paymentStatus === 'Paid' || d.paymentStatus === 'paid'
              ? 'Collected'
              : 'Pending',
          createdAt: typeof d.date === 'string' ? d.date : new Date(d.date).toISOString(),
        }));

      if (filter.search) {
        const q = filter.search.toLowerCase().trim();
        items = items.filter(
          (c) =>
            c.trackingNumber.toLowerCase().includes(q) ||
            c.customerName.toLowerCase().includes(q) ||
            c.agentName.toLowerCase().includes(q)
        );
      }
      if (filter.status && filter.status !== 'all') {
        items = items.filter((c) => c.status === filter.status);
      }
      if (filter.agentId) {
        items = items.filter((c) => c.agentId === filter.agentId);
      }
      const page = filter.page || 1;
      const pageSize = filter.pageSize || 10;
      const totalItems = items.length;
      const totalPages = Math.ceil(totalItems / pageSize) || 1;
      return {
        data: items.slice((page - 1) * pageSize, page * pageSize),
        pagination: { currentPage: page, totalPages, totalItems, pageSize },
      };
    }

    await delay(200);
    let items = mockStorage.getCollections();

    if (filter.search) {
      const q = filter.search.toLowerCase().trim();
      items = items.filter(
        (c) =>
          c.trackingNumber.toLowerCase().includes(q) ||
          c.customerName.toLowerCase().includes(q) ||
          c.agentName.toLowerCase().includes(q)
      );
    }

    if (filter.status && filter.status !== 'all') {
      items = items.filter((c) => c.status === filter.status);
    }

    if (filter.agentId) {
      items = items.filter((c) => c.agentId === filter.agentId);
    }

    if (filter.paymentMode && filter.paymentMode !== 'all') {
      items = items.filter((c) => c.paymentMode === filter.paymentMode);
    }

    const page = filter.page || 1;
    const pageSize = filter.pageSize || 10;
    const totalItems = items.length;
    const totalPages = Math.ceil(totalItems / pageSize) || 1;
    const paginatedData = items.slice((page - 1) * pageSize, page * pageSize);

    return {
      data: paginatedData,
      pagination: {
        currentPage: page,
        totalPages,
        totalItems,
        pageSize,
      },
    };
  },

  async getCollectionSummary(): Promise<CollectionSummary> {
    if (!isGuestSession()) {
      const res = await this.getCollections({ pageSize: 100 });
      const collections = res.data;
      let totalPendingAmount = 0;
      let totalCollectedAmount = 0;
      let totalSettledAmount = 0;
      let pendingCount = 0;
      let collectedCount = 0;
      let settledCount = 0;
      for (const c of collections) {
        if (c.status === 'Pending') { totalPendingAmount += c.amount; pendingCount++; }
        else if (c.status === 'Collected') { totalCollectedAmount += c.amount; collectedCount++; }
        else if (c.status === 'Settled') { totalSettledAmount += c.amount; settledCount++; }
      }
      return {
        totalPendingAmount,
        totalCollectedAmount,
        totalSettledAmount,
        pendingCount,
        collectedCount,
        settledCount,
      };
    }

    await delay(200);
    const collections = mockStorage.getCollections();

    let totalPendingAmount = 0;
    let totalCollectedAmount = 0;
    let totalSettledAmount = 0;
    let pendingCount = 0;
    let collectedCount = 0;
    let settledCount = 0;

    for (const c of collections) {
      if (c.status === 'Pending') {
        totalPendingAmount += c.amount;
        pendingCount++;
      } else if (c.status === 'Collected') {
        totalCollectedAmount += c.amount;
        collectedCount++;
      } else if (c.status === 'Settled') {
        totalSettledAmount += c.amount;
        settledCount++;
      }
    }

    return {
      totalPendingAmount,
      totalCollectedAmount,
      totalSettledAmount,
      pendingCount,
      collectedCount,
      settledCount,
    };
  },

  async settleCollections(input: SettleCollectionInput): Promise<Collection[]> {
    if (!isGuestSession()) {
      return [];
    }
    await delay(250);
    const collections = mockStorage.getCollections();
    const agents = mockStorage.getAgents();
    const now = new Date().toISOString();

    const settledList: Collection[] = [];
    let settledByAgentMap: Record<string, number> = {};

    const updated = collections.map((col) => {
      if (input.collectionIds.includes(col.id)) {
        const settledItem: Collection = {
          ...col,
          status: 'Settled',
          settledAt: now,
          settledBy: input.settledBy,
          notes: input.notes || col.notes,
        };
        settledList.push(settledItem);

        settledByAgentMap[col.agentId] =
          (settledByAgentMap[col.agentId] || 0) + col.amount;

        return settledItem;
      }
      return col;
    });

    mockStorage.setCollections(updated);

    // Update agent's pending and settled cash balances
    const updatedAgents = agents.map((agent) => {
      const amountToSettle = settledByAgentMap[agent.id];
      if (amountToSettle) {
        return {
          ...agent,
          pendingCashAmount: Math.max(0, agent.pendingCashAmount - amountToSettle),
          settledCashAmount: agent.settledCashAmount + amountToSettle,
        };
      }
      return agent;
    });
    mockStorage.setAgents(updatedAgents);

    return settledList;
  },

  async getCollectionById(id: string): Promise<Collection | null> {
    if (!isGuestSession()) {
      const res = await this.getCollections({ pageSize: 100 });
      return res.data.find((c) => c.id === id) || null;
    }
    await delay(150);
    const collections = mockStorage.getCollections();
    return collections.find((c) => c.id === id) || null;
  },
};
