import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import App from "./App";
import { CatalogPage } from "./public/CatalogPage";
import { CartProvider } from "./public/cart-context";
import { CheckoutPage } from "./public/CheckoutPage";
import { SentPage } from "./public/SentPage";
import { StoreLayout } from "./public/StoreLayout";
import "./styles.css";
import "./public/public.css";
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <CartProvider>
              <StoreLayout />
            </CartProvider>
          }
        >
          <Route index element={<CatalogPage />} />
          <Route path="pedido" element={<CheckoutPage />} />
          <Route path="pedido/enviado" element={<SentPage />} />
        </Route>
        <Route path="/admin" element={<App />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
);
