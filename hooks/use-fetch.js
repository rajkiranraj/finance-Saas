import { useRouter } from "next/navigation";
import { useSessionToken } from "@/components/clerk-session";
import { useRef, useState } from "react";
import { toast } from "sonner";

const useFetch = (cb) => {
  const pending = useRef(false);
  const getToken = useSessionToken();
  const router = useRouter();
  const [data, setData] = useState(undefined);
  const [loading, setLoading] = useState(null);
  const [error, setError] = useState(null);

  const fn = async (...args) => {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    setData(undefined);
    setError(null);

    try {
      const response = await cb(...args, await getToken());
      setData(response);
      if (response?.success) router.refresh();
      return response;
    } catch (error) {
      setError(error);
      toast.error(error.message);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };

  return { data, loading, error, fn, setData };
};

export default useFetch;
