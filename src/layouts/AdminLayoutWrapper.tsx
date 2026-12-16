import { AdminLayout } from "../components/layout/AdminLayout";
import { Outlet } from "react-router";

export function AdminLayoutWrapper() {
  return (
    <AdminLayout>
      <Outlet />
    </AdminLayout>
  );
}
