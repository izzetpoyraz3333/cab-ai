import { StatusPage } from "@/components/layout/status-page";

export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="This page drifted off the canvas."
      description="The page you are looking for doesn't exist or you don't have access to it."
    />
  );
}
