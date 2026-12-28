namespace IntecHub.Api.Domain;

/// <summary>The shared skill list, by area.</summary>
public static class SkillList
{
    public static readonly Dictionary<string, string[]> ByArea = new()
    {
        ["AI & Machine Learning"] = ["Python", "PyTorch", "TensorFlow", "MLflow", "LLM applications", "Computer vision", "Feature engineering"],
        ["Cloud & DevOps"] = ["Azure", "AWS", "Kubernetes", "Terraform", "Docker", "CI/CD", "Linux"],
        ["Cybersecurity & Risk"] = ["SIEM", "ISO 27001", "Penetration testing", "Incident response", "Microsoft Sentinel", "Risk assessment", "Network security"],
        ["Data & BI"] = ["SQL", "Power BI", "Microsoft Fabric", "Data modelling", "ETL pipelines", "DAX", "Databricks"],
        ["ERP & CRM"] = ["Dynamics 365", "Salesforce", "SAP S/4HANA", "Power Platform", "Apex", "Business Central", "Data migration"],
        ["Product & UX"] = ["Figma", "User research", "Product roadmaps", "Wireframes", "Requirements gathering", "Design systems", "Agile delivery"],
        ["Software Engineering"] = ["C#", ".NET", "Blazor", "TypeScript", "React", "REST APIs", "Test automation"],
        ["IT Operations"] = ["ITIL", "ServiceNow", "Microsoft 365", "Active Directory", "Intune", "Windows Server", "Service management"],
        ["Emerging Technology"] = ["IoT", "Embedded C", "ROS", "Edge computing", "MQTT", "Digital twins", "3D simulation"],
    };
}
