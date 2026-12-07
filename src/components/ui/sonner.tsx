import type * as React from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react"

const Toaster = ({ theme = "dark", ...props }: ToasterProps) => {
  return (
    <Sonner
      theme={theme}
      closeButton
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--glass-panel-tint)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--glass-border-outer)",
          "--border-radius": "14px",
        } as React.CSSProperties
      }
      toastOptions={{
        style: { backgroundImage: "var(--glass-surface-sheen)" },
        classNames: {
          toast:
            "cn-toast glass-material-panel shadow-lg border border-border/80",
          closeButton: "cn-toast-close",
          actionButton:
            "!rounded-lg !bg-foreground !text-background hover:!opacity-90 !font-medium !px-2.5 !py-1 !text-xs transition-opacity",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
