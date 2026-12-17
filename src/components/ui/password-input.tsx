import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type PasswordInputProps = Omit<ComponentProps<typeof Input>, "type" | "ref"> & {
  fieldLabel: string;
};

export default function PasswordInput({ fieldLabel, className, disabled, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative min-w-0">
      <Input {...props} type={visible ? "text" : "password"} disabled={disabled}
        className={cn("min-h-11 pe-12", className)} />
      <Button type="button" size="icon" variant="ghost" disabled={disabled}
        className="absolute end-0 top-0 h-full min-h-0 min-w-11 rounded-s-none"
        aria-label={`${visible ? "隐藏" : "显示"}${fieldLabel}`}
        onClick={() => setVisible((previous) => !previous)}>
        {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </Button>
    </div>
  );
}
