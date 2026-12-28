import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type PasswordInputProps = Omit<ComponentProps<typeof Input>, "type" | "ref"> & {
  fieldLabel: string;
  variant?: "auth" | "config";
};

export default function PasswordInput({ fieldLabel, variant = "auth", className, disabled, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const config = variant === "config";
  return (
    <div className={cn("relative min-w-0", config && "w-full")}>
      <Input {...props} type={visible ? "text" : "password"} disabled={disabled}
        className={cn(config ? "pr-10" : "min-h-11 pe-12", className)} />
      <Button type="button" size={config ? "icon-sm" : "icon"} variant="ghost" disabled={disabled}
        className={config
          ? "absolute inset-y-0 right-0.5 my-auto text-muted-foreground"
          : "absolute end-0 top-0 h-full min-h-0 min-w-11 rounded-s-none"}
        aria-pressed={visible}
        aria-label={`${visible ? "隐藏" : "显示"}${fieldLabel}`}
        onClick={() => setVisible((previous) => !previous)}>
        {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </Button>
    </div>
  );
}
