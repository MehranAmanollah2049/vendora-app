"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";

// Behavior only (arrow keys, roles, focus): each place draws its own tabs.
// Choosing with the arrow keys shows the panel at once.
const Tabs = TabsPrimitive.Root;
const TabsTrigger = TabsPrimitive.Tab;
const TabsContent = TabsPrimitive.Panel;

function TabsList(props: TabsPrimitive.List.Props) {
  return <TabsPrimitive.List activateOnFocus {...props} />;
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
