import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useI18n } from "../i18n";
import type { Cart, CheckoutPayload, Profile } from "../types/api";
import { api, type ProductQuery } from "./api";

export const keys = {
  store: (lang: string) => ["store", lang] as const,
  home: (lang: string) => ["home", lang] as const,
  categories: (lang: string) => ["categories", lang] as const,
  products: (lang: string, params: ProductQuery) => ["products", lang, params] as const,
  facets: (lang: string, category?: string) => ["facets", lang, category ?? ""] as const,
  product: (lang: string, slug: string) => ["product", lang, slug] as const,
  me: ["me"] as const,
  cart: ["cart"] as const,
  orders: ["orders"] as const,
  order: (number: string) => ["order", number] as const,
};

export function useStore() {
  const { lang } = useI18n();
  return useQuery({ queryKey: keys.store(lang), queryFn: api.store, staleTime: 10 * 60_000 });
}

export function useHome() {
  const { lang } = useI18n();
  return useQuery({ queryKey: keys.home(lang), queryFn: api.home, staleTime: 2 * 60_000 });
}

export function useCategories() {
  const { lang } = useI18n();
  return useQuery({ queryKey: keys.categories(lang), queryFn: api.categories, staleTime: 5 * 60_000 });
}

export function useProducts(params: ProductQuery) {
  const { lang } = useI18n();
  return useInfiniteQuery({
    queryKey: keys.products(lang, params),
    queryFn: ({ pageParam }) => api.products({ ...params, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.next ?? undefined,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useFacets(category?: string) {
  const { lang } = useI18n();
  return useQuery({ queryKey: keys.facets(lang, category), queryFn: () => api.facets(category), staleTime: 5 * 60_000 });
}

export function useProduct(slug: string) {
  const { lang } = useI18n();
  return useQuery({ queryKey: keys.product(lang, slug), queryFn: () => api.product(slug), staleTime: 60_000 });
}

export function useMe() {
  return useQuery({ queryKey: keys.me, queryFn: api.me, staleTime: 5 * 60_000 });
}

export function useUpdateMe() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.updateMe,
    onSuccess: (profile: Profile) => client.setQueryData(keys.me, profile),
  });
}

export function useCart() {
  return useQuery({ queryKey: keys.cart, queryFn: api.cart, staleTime: 30_000 });
}

export function useAddToCart() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ variantId, quantity }: { variantId: number; quantity?: number }) =>
      api.addToCart(variantId, quantity),
    onSuccess: (cart) => client.setQueryData(keys.cart, cart),
  });
}

/** Quantity changes update the UI instantly and roll back if the server refuses. */
export function useUpdateCartItem() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, quantity }: { id: number; quantity: number }) => api.updateCartItem(id, quantity),
    onMutate: async ({ id, quantity }) => {
      await client.cancelQueries({ queryKey: keys.cart });
      const previous = client.getQueryData<Cart>(keys.cart);
      if (previous) {
        const items = previous.items.map((line) =>
          line.id === id ? { ...line, quantity, line_total: line.variant.price * quantity } : line,
        );
        const valid = items.filter((line) => !line.problem);
        client.setQueryData<Cart>(keys.cart, {
          ...previous,
          items,
          subtotal: valid.reduce((sum, line) => sum + line.line_total, 0),
          count: valid.reduce((sum, line) => sum + line.quantity, 0),
        });
      }
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(keys.cart, context.previous);
    },
    onSuccess: (cart) => client.setQueryData(keys.cart, cart),
  });
}

export function useRemoveCartItem() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.removeCartItem(id),
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: keys.cart });
      const previous = client.getQueryData<Cart>(keys.cart);
      if (previous) {
        const items = previous.items.filter((line) => line.id !== id);
        const valid = items.filter((line) => !line.problem);
        client.setQueryData<Cart>(keys.cart, {
          items,
          has_problems: items.some((line) => line.problem),
          subtotal: valid.reduce((sum, line) => sum + line.line_total, 0),
          count: valid.reduce((sum, line) => sum + line.quantity, 0),
        });
      }
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous) client.setQueryData(keys.cart, context.previous);
    },
    onSuccess: (cart) => client.setQueryData(keys.cart, cart),
  });
}

export function useOrders() {
  return useInfiniteQuery({
    queryKey: keys.orders,
    queryFn: ({ pageParam }) => api.orders(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => last.next ?? undefined,
    staleTime: 30_000,
  });
}

export function useOrder(number: string) {
  return useQuery({ queryKey: keys.order(number), queryFn: () => api.order(number), staleTime: 15_000 });
}

export function useCreateOrder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: CheckoutPayload) => api.createOrder(payload),
    onSuccess: (order) => {
      client.setQueryData(keys.order(order.number), order);
      client.setQueryData<Cart>(keys.cart, { items: [], count: 0, subtotal: 0, has_problems: false });
      client.invalidateQueries({ queryKey: keys.orders });
      client.invalidateQueries({ queryKey: keys.me });
      client.invalidateQueries({ queryKey: ["product"] });
      client.invalidateQueries({ queryKey: ["products"] });
      client.invalidateQueries({ queryKey: ["home"] });
    },
  });
}

export function useCancelOrder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ number, reason }: { number: string; reason?: string }) => api.cancelOrder(number, reason),
    onSuccess: (order) => {
      client.setQueryData(keys.order(order.number), order);
      client.invalidateQueries({ queryKey: keys.orders });
      client.invalidateQueries({ queryKey: keys.me });
    },
  });
}
