import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import type { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";

import { ConfirmProvider, ToastProvider } from "../components/ui";
import { ApiError } from "../lib/api";
import { LoginPage } from "../pages/LoginPage";
import { AuthProvider, useAuth } from "./auth";

type AppRouter = ReturnType<typeof createBrowserRouter>;

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
      },
      mutations: { retry: false },
    },
  });
}

function Gate({ createRouter }: { createRouter: () => AppRouter }) {
  const { user } = useAuth();
  const [router] = useState(createRouter);
  if (!user) return <LoginPage />;
  return <RouterProvider router={router} />;
}

export function App({ client, createRouter }: { client: QueryClient; createRouter: () => AppRouter }) {
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>
            <Gate createRouter={createRouter} />
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
