import type { Meta, StoryObj } from "@storybook/react-vite";

import { PhaseCircle } from "./phase-circle";

const meta: Meta<typeof PhaseCircle> = {
  title: "Typography/StatusCircle",
  component: PhaseCircle,
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Creation: Story = {
  args: { label: "Creation", variant: "creation" },
};

export const Handling: Story = {
  args: { label: "Handling", variant: "handling" },
};

export const Finalization: Story = {
  args: { label: "Finalization", variant: "finalization" },
};

export const Finalized: Story = {
  args: { label: "Finalized", variant: "finalized" },
};
