import { Navigate, Routes, Route } from "react-router-dom";
import HomePage from "./pages/HomePage.jsx";
import ApiDetailPage from "./pages/ApiDetailPage.jsx";
import CategoryBrowsePage from "./pages/CategoryBrowsePage.jsx";
import CompanyHubPage from "./pages/CompanyHubPage.jsx";
import ServiceRedirectPage from "./pages/ServiceRedirectPage.jsx";
import EgovKeyPage from "./pages/EgovKeyPage.jsx";
import KeysPage from "./pages/KeysPage.jsx";
import Layout from "./components/Layout.jsx";
import FarcasterMode from "./mini/FarcasterMode.jsx";

export default function App() {
  return (
    <FarcasterMode>
      <WebApp />
    </FarcasterMode>
  );
}

function WebApp() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/keys" element={<KeysPage />} />
        <Route path="/setup/data-egov-key" element={<EgovKeyPage />} />
        <Route path="/mcp" element={<Navigate to="/" replace />} />
        <Route path="/setup/mcp" element={<Navigate to="/" replace />} />
        <Route path="/browse/:categorySlug" element={<CategoryBrowsePage />} />
        <Route path="/browse/:categorySlug/:companySlug" element={<CompanyHubPage />} />
        <Route path="/browse/:categorySlug/:companySlug/:apiId" element={<CompanyHubPage />} />
        <Route path="/services/:serviceSlug" element={<ServiceRedirectPage />} />
        <Route path="/services/:serviceSlug/:apiId" element={<ServiceRedirectPage />} />
        <Route path="/apis/:id" element={<ApiDetailPage />} />
      </Routes>
    </Layout>
  );
}
