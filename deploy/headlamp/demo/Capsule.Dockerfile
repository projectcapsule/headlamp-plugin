# Development image built from the official, checksum-verified Capsule release binary.
FROM busybox:1.38.0
ARG TARGETARCH
COPY capsule-linux-${TARGETARCH} /capsule
USER 65532:65532
ENTRYPOINT ["/capsule"]
