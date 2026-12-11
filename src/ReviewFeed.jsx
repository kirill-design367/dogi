import React, { useEffect, useState } from "react";
import { api } from "./ui";
export default function ReviewFeed() {
  const [reviews, setReviews] = useState(null),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    api("reviews", { signal: abort.signal })
      .then(setReviews)
      .catch((e) => {
        if (e.name !== "AbortError") setReviews(false);
      });
    return () => abort.abort();
  }, [retry]);
  return (
    <section className="voices">
      <h2>От вас.</h2>
      {reviews === null ? (
        <p>Загружаем отзывы…</p>
      ) : reviews === false ? (
        <button className="underlink" onClick={() => setRetry(retry + 1)}>
          Загрузить отзывы ещё раз
        </button>
      ) : reviews.length ? (
        <div className="review-stream">
          {reviews.map((r) => (
            <figure key={r.id}>
              {/^\/media\/reviews\/[\w.-]+$/.test(r.media_path) &&
                (r.media_type === "video" ? (
                  <video controls preload="none" src={r.media_path} />
                ) : (
                  <img loading="lazy" src={r.media_path} alt={r.pet_name} />
                ))}
              <blockquote>«{r.body}»</blockquote>
              <figcaption>{r.pet_name}</figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <p>Пока нет опубликованных отзывов.</p>
      )}
    </section>
  );
}
