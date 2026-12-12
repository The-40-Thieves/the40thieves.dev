# The baseline action groups all CSP alerts under one ID. Accept only the
# deprecation notice for browsers that still need the legacy reporting URL.
(.site | length > 0) and
all(.site[].alerts[] | select((.pluginid | tostring) == "10055");
  .alert == "CSP: Notices" and
  (.riskcode | tostring) == "1" and
  (.instances | length > 0) and
  all(.instances[];
    .param == "content-security-policy" and
    (.evidence | contains("report-uri /csp-report; report-to csp-endpoint")) and
    (.otherinfo | gsub("\\s+$"; "")) == "Warnings:\nThe report-uri directive has been deprecated in favor of the new report-to directive"
  )
)
