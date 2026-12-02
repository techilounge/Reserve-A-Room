"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme } = useTheme()

  return (
    <Sonner
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      className="toaster group"
      richColors
      closeButton
      position="top-right"
      visibleToasts={3}
      duration={5500}
      offset={{ top: 80, right: 24 }}
      mobileOffset={{ top: 72, left: 16, right: 16 }}
      containerAriaLabel="Notifications"
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "0.875rem",
          "--success-bg": "var(--success-soft)",
          "--success-text": "var(--success-soft-foreground)",
          "--info-bg": "var(--info-soft)",
          "--info-text": "var(--info-soft-foreground)",
          "--warning-bg": "var(--warning-soft)",
          "--warning-text": "var(--warning-soft-foreground)",
          "--error-bg": "var(--danger-soft)",
          "--error-text": "var(--danger-soft-foreground)",
          "--error-border": "var(--danger-border)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "app-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
