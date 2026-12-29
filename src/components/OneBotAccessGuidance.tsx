export default function OneBotAccessGuidance() {
  return (
    <div className="space-y-1 text-sm text-muted-foreground">
      <p className="[overflow-wrap:anywhere]">
        跨主机或反代接入时，建议在 <code>config/pallas.toml</code> 的 <code>[env]</code> 中配置 <code>ONEBOT_ACCESS_TOKEN</code>，重启 Bot 后在协议端填入相同的访问令牌
      </p>
      <p>控制台密钥用于登录，API Key 用于调用 AI 或搜索服务，OneBot 访问令牌用于协议端连接 Bot</p>
    </div>
  );
}
