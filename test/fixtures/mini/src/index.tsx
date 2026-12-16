import { useState, useEffect } from "react";
import { Button, Text, Toggle, VStack, useConfig, useEntity, useService } from "@homatic/sdk";

export default function Mini() {
  const { light } = useConfig<{ light: string }>();
  const l = useEntity(light);
  const call = useService();
  const [n, setN] = useState(0);
  const [late, setLate] = useState("");
  useEffect(() => { const t = setTimeout(() => setLate("timer"), 10); return () => clearTimeout(t); }, []);
  return (
    <VStack spacing={4}>
      <Text>{`${l.attributes.friendly_name ?? light}: ${l.state} ${late}`}</Text>
      <Toggle value={l.state === "on"} onChange={() => call("light", "toggle", { entity_id: light })} />
      <Button onPress={() => setN(n + 1)}>{`n=${n}`}</Button>
    </VStack>
  );
}
