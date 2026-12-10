import React from "react";
import { McpServerPanel } from "./McpServerPanel";
import { McpClientPanel } from "./McpClientPanel";

export const McpSection: React.FC = () => {
  return (
    <div className="space-y-4">
      <McpServerPanel />
      <McpClientPanel />
    </div>
  );
};
